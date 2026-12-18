package ch.benedict.m321.chatservice.controller;

import ch.benedict.m321.chatservice.dto.ChatMessage;
import ch.benedict.m321.chatservice.repository.MessageHistoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Liefert den Verlauf eines Raums ueber HTTP (Spezifikation 3.2).
 *
 * Bisher konnte dieser Dienst Nachrichten nur annehmen und live
 * zustellen; gelesen wurde die Datenbank allein beim Nachliefern im
 * Stream. Die Oberflaeche braucht beim Betreten eines Raums aber den
 * bisherigen Verlauf, und dafuer gab es keinen Weg — Szenario S2.
 *
 * Es gibt bewusst keinen HistoryService dazwischen: Der Endpunkt reicht
 * eine Abfrage durch und begrenzt eine Zahl. Eine Schicht nur zum
 * Durchreichen wuerde das Lesen erschweren, nicht erleichtern.
 */
@Slf4j
@RestController
@RequiredArgsConstructor
public class HistoryController {

    /**
     * Wie viele Nachrichten ohne Angabe geliefert werden.
     *
     * Derselbe Wert steht unten als Zeichenkette in der Annotation, weil
     * Annotationen nur Konstanten erlauben. Aendert sich einer, muss der
     * andere mit.
     */
    public static final int DEFAULT_LIMIT = 50;

    /**
     * Obergrenze fuer limit.
     *
     * Ohne Deckel koennte ein einziger Aufruf den ganzen Raum anfordern.
     * Die Antwort muesste vollstaendig in den Hauptspeicher, und die
     * Abfrage verloere den Vorteil des Index.
     */
    public static final int MAX_LIMIT = 200;

    private final MessageHistoryRepository messageHistoryRepository;

    /**
     * Die letzten Nachrichten eines Raums, aelteste zuerst.
     *
     * Fehlt roomId oder ist sie keine UUID, antwortet Spring mit 400,
     * bevor diese Methode laeuft. Ein leerer Raum ist dagegen kein Fehler:
     * Er ergibt 200 mit einer leeren Liste, denn "noch nichts geschrieben"
     * ist ein normaler Zustand.
     */
    @GetMapping("/messages")
    public List<ChatMessage> history(@RequestParam UUID roomId,
                                     @RequestParam(defaultValue = "50") int limit) {
        int limitToUse = limitWithinBounds(limit);
        List<ChatMessage> messages = messageHistoryRepository.findLatest(roomId, limitToUse);
        int messageCount = messages.size();
        log.info("History for room {} returned {} messages", roomId, messageCount);
        return messages;
    }

    /**
     * Haelt limit zwischen 1 und MAX_LIMIT.
     *
     * Eine 0 oder eine negative Zahl koennte man auch mit 400 ablehnen.
     * Hier gilt stattdessen der Standardwert: Die Oberflaeche soll den
     * Verlauf bekommen, auch wenn jemand von Hand Unsinn in die Adresse
     * tippt.
     */
    private int limitWithinBounds(int requested) {
        if (requested < 1) {
            return DEFAULT_LIMIT;
        }
        if (requested > MAX_LIMIT) {
            return MAX_LIMIT;
        }
        return requested;
    }
}
