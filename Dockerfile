FROM maven:3.9.16-amazoncorretto-25
RUN yum update -y && yum install -y git
WORKDIR /app
COPY pom.xml ./
COPY telegram-bot/pom.xml telegram-bot/
COPY telegram-bot/src/ telegram-bot/src/
RUN mvn clean package
CMD ["mvn", "install"]