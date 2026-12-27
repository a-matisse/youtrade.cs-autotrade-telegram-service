# Каталог компонентов сайта Y.CS

Применяйте вместе с [дизайн-системой](design-system.md). В примерах опущены импорты и получение данных. Ссылки в тексте ведут на реализации. Код React предполагает существующую оболочку приложения.

## Страница и навигация

- [SiteLayout](../../webapp/src/components/layout/SiteLayout.tsx) уже оборачивает [маршруты](../../webapp/src/App.tsx). Возвращайте из страницы один main. Шапка, переключатель темы, футер, уведомления и состояние маски сохраняются между маршрутами. Для закрытой страницы используйте существующий RequireAuth.
- [SiteLink](../../webapp/src/components/layout/SiteLink.tsx) принимает href и атрибуты ссылки. Внутри сайта он сохраняет оболочку, при переходе между сайтом и обучением переносит тему. Для перехода используйте ссылку, для действия на странице — button.
- [Шапка](../../webapp/src/components/layout/SiteHeader.tsx) содержит [меню аккаунта](../../webapp/src/components/layout/SiteAccountMenu.tsx). Варианты — гость, восстановление сессии, авторизованный пользователь, кабинет. [Кошелёк](../../webapp/src/components/layout/SitePortfolioBalance.tsx) включается только в кабинете. Проверьте клавиатуру, выход, повтор запроса и скрытые данные.
- [SiteFooter](../../webapp/src/components/layout/SiteFooter.tsx) и [SiteFooter.vue](../../user-docs/.vitepress/theme/SiteFooter.vue) используют [общий текст и ссылки](../../shared/site/navigation.ts) и [один CSS-контейнер](../../shared/site/footer.css). Меняйте состав в общем источнике, структуру сверяйте в обоих шаблонах. В обучении оболочку подключает [Layout.vue](../../user-docs/.vitepress/theme/Layout.vue). В автономном HTML её встраивает [пререндеринг](../../webapp/scripts/prerender.mjs). Проверьте отсутствие наложений при ширине контейнера 300 и 301 px.

```tsx
<main className="results">
  <h1>Результаты</h1>
  <SiteLink href="/terms" className="site-control site-control--quiet site-control--large">
    Оферты и условия
  </SiteLink>
</main>
```

```css
.results {
  width: var(--site-content-width);
  margin-inline: auto;
  padding-block: var(--site-space-24);
  color: var(--site-ink);
}

@media (max-width: 620px) {
  .results {
    width: var(--site-compact-width);
  }
}
```

## Действия, иконки и поля

Выберите базовый класс и одно оформление из [buttons.css](../../shared/site/buttons.css). Для основной кнопки шапки подходит solid, в форме — accent, для второго действия — quiet. Модификаторы icon и large задают размеры. На всегда светлой или тёмной поверхности задайте родителю `site-control-surface--light` или `site-control-surface--dark`. Кнопки VitePress brand и alt уже сопоставлены с общими стилями.

```tsx
<button type="submit" disabled={saving} className="site-control site-control--accent site-control--large">
  Сохранить
</button>
<button type="button" onClick={close} aria-label="Закрыть"
  className="site-control site-control--quiet site-control--icon site-control--large">
  <svg aria-hidden="true"><use href={`${icons}#close`}/></svg>
</button>
```

Импорт спрайта с `?no-inline` показан в [Toast](../../webapp/src/components/ui/Toast.tsx). Для переключателя используйте aria-pressed. Проверьте состояния hover, focus-visible, active, disabled и управление без мыши. Для логотипа поставщика входа сохраняйте фирменное изображение.

[PortfolioFilter](../../webapp/src/components/portfolio/PortfolioFilter.tsx) принимает label и свойства select. В кабинете он связывает подпись с нативным полем и показывает клавиатурный фокус. Для независимой формы соблюдайте ту же высоту поля и явно свяжите label с контролом.

```tsx
<PortfolioFilter label="Период" value={period} onChange={event => choosePeriod(event.target.value)}>
  <option value="7">7 дней</option>
  <option value="30">30 дней</option>
</PortfolioFilter>
```

## Секция, загрузка и сообщение об ошибке

[PortfolioSection](../../webapp/src/components/portfolio/PortfolioSection.tsx) принимает результат [usePortfolioData](../../webapp/src/components/portfolio/usePortfolioData.ts), заголовок, действия и нижнюю область. Передавайте устойчивую функцию загрузки и scope текущего портфеля. При повторном использовании одного запроса оставьте один источник уведомления. Сохраните видимые данные при фоновом обновлении. Состояния устаревания и повтора должны оставаться доступными.

```tsx
const summary = usePortfolioData(loadSummary)
return <PortfolioSection title="Капитал" {...summary} scope={tdpId}>
  {summary.data && <PortfolioAmount value={summary.data.capital.totalCapitalUsd}/>}
</PortfolioSection>
```

Для самостоятельной операции возьмите [useNotifications](../../webapp/src/components/ui/notifications.ts) внутри компонента. Передавайте безопасное сообщение, исключите технические ответы и реквизиты.

```tsx
const notifications = useNotifications()
function reportFailure() {
  notifications.error('Повторите попытку', 'Не удалось сохранить изменения')
}
```

[SiteNotifications](../../webapp/src/components/ui/SiteNotifications.tsx) уже смонтирован. Для таблицы используйте [позиции](../../webapp/src/components/portfolio/PortfolioPositions.tsx) как пример сохранения места при смене страниц. Проверьте полную, пустую и короткую последнюю страницу, ошибку и повтор. Текущая таблица доступна на настольной ширине.

## Суммы и графики

[PortfolioAmount](../../webapp/src/components/portfolio/PortfolioAmount.tsx) применяет форматирование и маску кабинета. signed показывает направление изменения, percent включает проценты, highlight предназначен для изменившегося значения. [MoneyGroup](../../webapp/src/components/ui/MoneyGroup.tsx) управляет переносами уже отформатированной строки. Для приватных данных требуется PortfolioAmount.

```tsx
<PortfolioAmount value={balanceUsd}/>
<PortfolioAmount value={profitUsd} signed highlight/>
<PortfolioAmount value={returnPercent} percent signed/>
```

[ChartTooltip](../../webapp/src/components/ui/ChartTooltip.tsx) получает координаты в процентах области SVG. Его родитель содержит svg и находится внутри .portfolio-chart или .profit-chart. Передайте класс оформления. Обработчики [useChartCursor](../../webapp/src/hooks/useChartCursor.ts) и ref ставятся как в [истории капитала](../../webapp/src/components/portfolio/PortfolioHistoryChart.tsx). Для нового контейнера сначала расширьте контракт расчёта границ. Проверьте края, изменение размера, клавиши Home, End, стрелки, Escape и вертикальную прокрутку пальцем.

В истории капитала координаты маркера и подсказки берите с видимой линии даже при привязке к замеру. Например, на сглаженном пике используйте `pointOnCurve(curve.segments, cursor.x)` для положения, а сумму и время берите из выбранного замера. Для единственного замера используйте его точку.

```tsx
<ChartTooltip className="portfolio-chart-tooltip" x={point.x} y={point.y}>
  <time dateTime={isoDate}>{label}</time>
  <strong><PortfolioAmount value={value}/></strong>
</ChartTooltip>
```

## Проверки

Из корня проекта после установки зависимостей через npm ci в обоих приложениях выполните команды ниже. Статический контроль запускается и через lint.

```powershell
npm --prefix webapp run check:design
npm --prefix webapp run lint
npm --prefix webapp run build
npm --prefix user-docs run build
```

[Проверка CSS](../../webapp/scripts/check-design.mjs) охватывает общие стили, приложение и тему обучения. Встроенный загрузчик до запуска приложения, SVG и динамические значения JS требуют осмотра отдельно. Для проверки в браузере нужны обе сборки, Playwright с браузерами и локальная [имитация авторизации](../../postman/mocks/web-auth/default.js) через Postman на 4921 с префиксом /backend. При другом порте задайте WEB_AUTH_MOCK_PORT. В PowerShell запустите по одному режиму в отдельном процессе.

```powershell
node webapp/scripts/check-startup.mjs
node webapp/scripts/check-auth.mjs
$env:UI_ENGINE = 'chromium'
node webapp/scripts/check-auth.mjs
Remove-Item Env:UI_ENGINE
$env:UI_MOTION = '1'
node webapp/scripts/check-auth.mjs
Remove-Item Env:UI_MOTION
```

[Матрица браузеров](../../webapp/scripts/check-interface.mjs) включается через UI_ENGINE. Повторите для firefox и webkit. WebKit требует UI_TLS_DIR с локальными key.pem и cert.pem для Secure cookie. Для изменений истории и восстановления выбора проверьте также режим UI_CONTINUITY=1. Не используйте реальные аккаунты. Дополните проверку на телефоне, если затронуты касания. В отчёте укажите пройденные сценарии и оставшиеся пробелы.
