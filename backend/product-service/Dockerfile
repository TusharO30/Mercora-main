# Build stage
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /workspace

COPY pom.xml .
COPY inventory-service/pom.xml inventory-service/pom.xml
COPY user-service/pom.xml user-service/pom.xml
COPY order-service/pom.xml order-service/pom.xml
COPY product-service/pom.xml product-service/pom.xml
COPY payment-service/pom.xml payment-service/pom.xml
COPY api-gateway/pom.xml api-gateway/pom.xml

COPY product-service/src product-service/src

# Use BuildKit cache mount to preserve Maven dependencies across rebuilds
RUN --mount=type=cache,target=/root/.m2 mvn -q -pl product-service -am -DskipTests package

# Runtime stage
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S -g 10001 spring && adduser -S -u 10001 -G spring spring
USER 10001
COPY --from=build /workspace/product-service/target/product-service.jar app.jar
# JAVA_OPTS lets operators tune without rebuilding. ExitOnOutOfMemoryError: die and be restarted by the
# orchestrator instead of limping along half-dead after an OOM. 70% heap leaves room for metaspace, thread
# stacks and Netty's off-heap buffers (75% plus those is a common cause of container OOM-kills).
ENV JAVA_OPTS="-XX:MaxRAMPercentage=70 -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/./urandom"
EXPOSE 8083
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8083/actuator/health/readiness >/dev/null || exit 1
# `exec` so the JVM is PID 1 and receives SIGTERM directly -> Spring's graceful shutdown runs.
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
