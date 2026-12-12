package br.com.exemplo.faturamento;

import io.restassured.RestAssured;
import io.restassured.builder.RequestSpecBuilder;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import org.junit.jupiter.api.BeforeAll;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Base for integration tests: they talk to the application running in docker-compose.test.yml over HTTP.
 * Nothing of the application is mocked; only external services are simulated (WireMock).
 */
public abstract class ApiIT {

    protected static final String BASE_URL = System.getProperty("it.baseUrl", "http://localhost:8081");
    protected static final String KEYCLOAK_URL = System.getProperty("it.keycloakUrl", "http://localhost:8180");
    private static final Map<String, String> TOKENS = new ConcurrentHashMap<>();

    @BeforeAll
    static void configureRestAssured() {
        RestAssured.baseURI = BASE_URL;
        RestAssured.enableLoggingOfRequestAndResponseIfValidationFails();
    }

    /** Request as a user of the test realm (faturista, atendente, auditor). */
    protected static RequestSpecification as(String user) {
        return new RequestSpecBuilder()
                .setContentType(ContentType.JSON)
                .addHeader("Authorization", "Bearer " + token(user))
                .build();
    }

    protected static RequestSpecification anonymous() {
        return new RequestSpecBuilder().setContentType(ContentType.JSON).build();
    }

    private static String token(String user) {
        return TOKENS.computeIfAbsent(user, u -> RestAssured.given()
                .baseUri(KEYCLOAK_URL)
                .contentType(ContentType.URLENC)
                .formParam("grant_type", "password")
                .formParam("client_id", "it-tests")
                .formParam("username", u)
                .formParam("password", "test-only")
                .post("/realms/test/protocol/openid-connect/token")
                .then().statusCode(200)
                .extract().path("access_token"));
    }
}
