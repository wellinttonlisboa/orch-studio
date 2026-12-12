package br.com.exemplo.faturamento;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.notNullValue;

/**
 * Card 1234: limite de faturamento sem autorização.
 * Each test name starts with the test case id of test-plan.md, so `orch test-run` links the result to the case.
 */
class FaturaLimiteIT extends ApiIT {

    private static Map<String, Object> fatura(String valor, String carteirinha) {
        return Map.of("atendimentoId", UUID.randomUUID().toString(), "valor", valor, "carteirinha", carteirinha);
    }

    // Caminho feliz
    @Test
    @DisplayName("TEST-2 fatura dentro do limite é criada e gravada")
    void createsInvoiceWithinLimit() {
        String id = given().spec(as("faturista")).body(fatura("950.00", "123-OK"))
                .post("/api/faturas")
                .then().statusCode(201).body("situacao", equalTo("EMITIDA")).extract().path("id");
        // Persistence: read back what was written
        given().spec(as("faturista")).get("/api/faturas/{id}", id)
                .then().statusCode(200).body("valor", equalTo(950.00f));
    }

    // Limites e valores de borda
    @ParameterizedTest(name = "TEST-3 valor {0} retorna {1}")
    @CsvSource({"999.99, 201", "1000.00, 201", "1000.01, 422", "0.00, 400", "-1.00, 400"})
    void boundaries(String valor, int status) {
        given().spec(as("faturista")).body(fatura(valor, "123-OK"))
                .post("/api/faturas")
                .then().statusCode(status);
    }

    @Test
    @DisplayName("TEST-3 acima do limite devolve a mensagem de autorização necessária")
    void aboveLimitExplainsWhy() {
        given().spec(as("faturista")).body(fatura("1500.00", "123-OK"))
                .post("/api/faturas")
                .then().statusCode(422).body("codigo", equalTo("LIMITE_EXCEDIDO"));
    }

    // Autenticação e autorização
    @Test
    @DisplayName("TEST-4 sem token devolve 401")
    void withoutToken() {
        given().spec(anonymous()).body(fatura("100.00", "123-OK")).post("/api/faturas").then().statusCode(401);
    }

    @Test
    @DisplayName("TEST-4 papel sem permissão de faturar devolve 403")
    void wrongRole() {
        given().spec(as("atendente")).body(fatura("100.00", "123-OK")).post("/api/faturas").then().statusCode(403);
    }

    // Falha de dependência (WireMock: convenio-indisponivel.json, convenio-lento.json)
    @Test
    @DisplayName("TEST-5 convênio indisponível devolve 503 e não grava a fatura")
    void insurerDown() {
        Map<String, Object> body = fatura("300.00", "999-INDISPONIVEL");
        given().spec(as("faturista")).body(body).post("/api/faturas")
                .then().statusCode(503).body("codigo", equalTo("CONVENIO_INDISPONIVEL"));
        given().spec(as("faturista")).queryParam("atendimentoId", body.get("atendimentoId"))
                .get("/api/faturas").then().statusCode(200).body("size()", equalTo(0));
    }

    @Test
    @DisplayName("TEST-5 convênio lento estoura o timeout configurado e devolve 504")
    void insurerSlow() {
        given().spec(as("faturista")).body(fatura("300.00", "888-LENTO")).post("/api/faturas")
                .then().statusCode(504);
    }

    // Concorrência e idempotência
    @Test
    @DisplayName("TEST-6 a mesma fatura enviada duas vezes gera um único registro")
    void idempotent() {
        Map<String, Object> body = fatura("200.00", "123-OK");
        String key = UUID.randomUUID().toString();
        String first = given().spec(as("faturista")).header("Idempotency-Key", key).body(body)
                .post("/api/faturas").then().statusCode(201).extract().path("id");
        given().spec(as("faturista")).header("Idempotency-Key", key).body(body)
                .post("/api/faturas").then().statusCode(200).body("id", equalTo(first));
    }

    @Test
    @DisplayName("TEST-6 envios simultâneos para o mesmo atendimento não duplicam a fatura")
    void concurrent() {
        Map<String, Object> body = fatura("200.00", "123-OK");
        var calls = IntStream.range(0, 5).mapToObj(i -> CompletableFuture.supplyAsync(() ->
                given().spec(as("faturista")).body(body).post("/api/faturas").statusCode())).toList();
        long created = calls.stream().map(CompletableFuture::join).filter(s -> s == 201).count();
        org.junit.jupiter.api.Assertions.assertEquals(1, created);
        given().spec(as("faturista")).queryParam("atendimentoId", body.get("atendimentoId"))
                .get("/api/faturas").then().body("size()", equalTo(1)).body("[0].id", notNullValue());
    }
}
