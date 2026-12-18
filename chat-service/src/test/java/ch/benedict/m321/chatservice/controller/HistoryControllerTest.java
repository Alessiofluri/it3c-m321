package ch.benedict.m321.chatservice.controller;

import ch.benedict.m321.chatservice.dto.ChatMessage;
import ch.benedict.m321.chatservice.repository.MessageHistoryRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Prueft die Begrenzung von limit ohne Datenbank.
 *
 * Was die Abfrage selbst tut, prueft der Integrationstest des Repositories
 * gegen eine echte Postgres. Hier geht es nur um die Zahl, die der
 * Endpunkt weiterreicht — dafuer braucht es keinen Container.
 */
class HistoryControllerTest {

    /**
     * Ein Test-Doppel: Es merkt sich das limit, statt zu lesen.
     *
     * Von Hand geschrieben statt mit einem Mock-Framework, wie bei
     * RecordingPublisher im MessageServiceTest — so sieht man beim Lesen,
     * was passiert.
     */
    private static class RecordingRepository extends MessageHistoryRepository {

        private int requestedLimit;

        RecordingRepository() {
            // Das Doppel benutzt das JdbcTemplate nie, deshalb null.
            super(null);
        }

        @Override
        public List<ChatMessage> findLatest(UUID roomId, int limit) {
            this.requestedLimit = limit;
            return List.of();
        }
    }

    /** Ohne Angabe gilt der Standardwert aus der Spezifikation. */
    @Test
    void usesTheDefaultLimitWhenNoneIsGiven() {
        RecordingRepository repository = new RecordingRepository();
        HistoryController controller = new HistoryController(repository);

        controller.history(UUID.randomUUID(), HistoryController.DEFAULT_LIMIT);

        assertEquals(50, repository.requestedLimit);
    }

    /**
     * Ein zu grosses limit wird gekappt.
     *
     * Ohne Deckel koennte ein einziger Aufruf den ganzen Raum anfordern.
     */
    @Test
    void capsALimitThatIsTooLarge() {
        RecordingRepository repository = new RecordingRepository();
        HistoryController controller = new HistoryController(repository);

        controller.history(UUID.randomUUID(), 5000);

        assertEquals(HistoryController.MAX_LIMIT, repository.requestedLimit);
    }

    /** Eine 0 oder eine negative Zahl faellt auf den Standardwert zurueck. */
    @Test
    void fallsBackToTheDefaultForAnImpossibleLimit() {
        RecordingRepository repository = new RecordingRepository();
        HistoryController controller = new HistoryController(repository);

        controller.history(UUID.randomUUID(), 0);

        assertEquals(HistoryController.DEFAULT_LIMIT, repository.requestedLimit);
    }
}
