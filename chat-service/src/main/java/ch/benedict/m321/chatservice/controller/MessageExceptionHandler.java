package ch.benedict.m321.chatservice.controller;

import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.AmqpException;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Übersetzt Broker-Fehler in eine ehrliche HTTP-Antwort.
 *
 * Ohne diese Klasse würde Spring eine 500 zurückgeben — "unser Fehler,
 * keine Ahnung". 503 sagt dem Aufrufer, dass es sich lohnt, es später
 * erneut zu versuchen.
 */
@RestControllerAdvice
@Slf4j
public class MessageExceptionHandler {

    @ExceptionHandler(AmqpException.class)
    public ResponseEntity<String> handleBrokerNotAvailable(AmqpException exception) {
        log.error("Broker not reachable, message rejected", exception);

        String body = "Nachricht nicht gesendet: der Broker ist nicht erreichbar.";
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(body);
    }

    /**
     * Die Datenbank ist nicht erreichbar.
     *
     * Betrifft nur den Verlauf (GET /messages). Der Sendeweg fasst die
     * Datenbank nie an, dort kann dieser Fehler gar nicht entstehen.
     *
     * 503 und nicht 500, aus demselben Grund wie oben: Der Dienst selbst
     * ist in Ordnung, nur eine Abhaengigkeit fehlt — ein zweiter Versuch
     * hat Aussicht auf Erfolg.
     */
    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<String> handleDatabaseNotAvailable(DataAccessException exception) {
        log.error("Database not reachable, history not delivered", exception);

        String body = "Verlauf nicht geladen: die Datenbank ist nicht erreichbar.";
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(body);
    }
}
