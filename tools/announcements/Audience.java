import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.List;
import java.util.stream.Collectors;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

// A private pipe to the publisher. No application context, HTTP listener, DDL or scheduled work.
public class Audience {
    @Entity @Table(name="telegram_data", schema="public")
    public static class Binding { @Id Long id; }

    public interface Chats extends Repository<Binding,Long> {
        @Query(nativeQuery=true, value="select current_setting('transaction_read_only')")
        String readOnly();

        // The configured database holds keys. Resolve just the bot database on the same cluster.
        @Query(nativeQuery=true, value="""
            select datname from pg_catalog.pg_database
            where datallowconn and not datistemplate and has_database_privilege(datname,'CONNECT')
              and datname ~ '^lis[a-z0-9_-]*bot[a-z0-9_-]*$'
              and datname !~ '(test|backup|copy|archive|userbot|stat|dev|stage)'
            """)
        List<String> botDatabases();

        String ELIGIBLE = """
            from public.telegram_data t
            join public.youtrade_data y on y.id=t.ytd_id
            where t.chat_tg_id between 1 and 4503599627370495
              and t.chat_tg_id <> :bot
              and not exists (select 1 from public.youtrade_news_telegram_chat n
                              where n.chat_id=t.chat_tg_id and n.allowed is false)
              and not exists (
                select 1 from public.telegram_data other
                left join public.youtrade_data account on account.id=other.ytd_id
                where other.chat_tg_id=t.chat_tg_id
                  and (account.id is null or account.blocked_until > timezone('UTC',current_timestamp)
                    or exists (select 1 from public.telegram_data_block_period b
                               where b.td_id=other.id and b.unblocked_at is null
                                 and b.blocked_at <= timezone('UTC',current_timestamp)
                                 and (b.blocked_until is null or b.blocked_until > timezone('UTC',current_timestamp)))))
            """;

        @Query(nativeQuery=true, value="select count(distinct t.chat_tg_id) " + ELIGIBLE)
        long countEligible(@Param("bot") long bot);

        @Query(nativeQuery=true, value="select distinct t.chat_tg_id " + ELIGIBLE + " order by t.chat_tg_id")
        List<Long> snapshot(@Param("bot") long bot);

        @Query(nativeQuery=true, value="select exists(select 1 " + ELIGIBLE + " and t.chat_tg_id=:chat)")
        boolean available(@Param("bot") long bot, @Param("chat") long chat);
    }

    private static SessionFactory connect(String url) {
        var cfg = new Configuration().addAnnotatedClass(Binding.class);
        cfg.setProperty("hibernate.connection.url",url + "?readOnly=true&readOnlyMode=always&connectTimeout=5&socketTimeout=12"
            + "&options=-c%20default_transaction_read_only%3Don%20-c%20statement_timeout%3D8000");
        cfg.setProperty("hibernate.connection.username",System.getenv("DB_UNAME"));
        cfg.setProperty("hibernate.connection.password",System.getenv("DB_PASSWORD"));
        cfg.setProperty("hibernate.connection.pool_size","1");
        cfg.setProperty("hibernate.boot.allow_jdbc_metadata_access","false");
        cfg.setProperty("hibernate.dialect","org.hibernate.dialect.PostgreSQLDialect");
        cfg.setProperty("hibernate.hbm2ddl.auto","none");
        return cfg.buildSessionFactory();
    }

    private static Chats reader(jakarta.persistence.EntityManager em) {
        var db = new JpaRepositoryFactory(em).getRepository(Chats.class);
        if (!"on".equals(db.readOnly())) throw new IllegalStateException();
        return db;
    }

    public static void main(String[] args) {
        try {
            String url = System.getenv("DB_HOST_TERTIARY");
            long bot = Long.parseLong(System.getenv("MAIN_BOT_ID"));
            try (var factory = connect(url); var em = factory.createEntityManager()) {
                var matches = reader(em).botDatabases();
                if (matches.size()!=1) throw new IllegalStateException();
                url = url.substring(0,url.lastIndexOf('/')+1) + matches.getFirst();
            }
            try (var factory = connect(url); var em = factory.createEntityManager();
                 var input = new BufferedReader(new InputStreamReader(System.in))) {
                var db = reader(em);
                for (String line; (line=input.readLine())!=null;) {
                    String response = switch (line) {
                        case "count" -> Long.toString(db.countEligible(bot));
                        case "snapshot" -> db.snapshot(bot).stream().map(String::valueOf).collect(Collectors.joining(","));
                        default -> db.available(bot,Long.parseLong(line)) ? "yes" : "no";
                    };
                    System.out.println("ok " + response);
                }
            }
        } catch (Throwable failure) {
            // Never print driver exceptions, credentials, SQL or recipient data.
            System.exit(1);
        }
    }
}
