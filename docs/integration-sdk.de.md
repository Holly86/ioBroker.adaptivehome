# Hersteller erweitern (SDK v1)

Die bevorzugte Erweiterung ist ein ausdrücklich vom Betreiber installiertes JSON-Profil. Das Beispiel
`examples/integrations/lumenlab.json` verwendet einen zusätzlichen synthetischen Hersteller mit eigenen
Datenpunktstrukturen. Es erhält keinen freien Datenpunktschreiber und lädt keine Skripte oder URLs nach.

1. Definiere eine eindeutige Integrationskennung, API-Version 1 und die zulässigen ioBroker-Backendpräfixe.
2. Beschreibe geprüfte Backendversionen, exakte Datenpunktsuffixe, Quelltyp, Einheit, positive Skalierung
   und Lese-/Schreibfähigkeit. Verfügbare Metadaten begrenzen die tatsächlich mögliche Zuordnung.
3. Prüfe die Definition mit `node scripts/validate-integration.cjs profil.json` nach dem Build.
4. Verwende den gemeinsamen Vertragstest `runIntegrationContract` aus `iobroker.adaptivehome/sdk` mit
   anonymen Objekt-/Messwertbeispielen. Entdeckung darf keine Schreibfreigabe erzeugen.
5. Trage die Definition als Element der Liste `integrationProfiles` in den technischen Instanzeinstellungen
   ein. Nach Neustart steht sie zur Entdeckung und Zuordnung bereit; vorhandene Fachregeln bleiben gleich.
6. Bestätige physische Identität, Gruppenmitglieder, exklusiven Schreiber, genaue Rückmeldung und Grenzen
   im Admin. Erst eine gültige aktivierte Konfiguration kann Befehle erzeugen.

Die Paketausgaben `/sdk` und `/contracts` bilden die versionierte Schnittstelle. Unbekannte Felder,
falsche API-Versionen, doppelte Registrierungen und nicht erlaubte Typen/Einheiten/Pfade werden abgelehnt.
Suffixe sind Literale, keine frei ausführbaren regulären Ausdrücke. Neue API-Hauptversionen erfordern
eine ausdrückliche Migration. Komplexere geprüfte Erweiterungen können eine IntegrationManifest-
Implementierung beitragen; Lesen, Normalisierung, Executor, Budgets und Rückmeldungen bleiben gemeinsame
Kerndienste. Eine neue Fähigkeit braucht dokumentierte Einheit, Datengüte und konsumierende Fachregeln.

Identitäten bezeichnen den tatsächlichen Ausgang einschließlich Kanal. Gruppen müssen sämtliche
memberPhysicalIds angeben. Zuständigkeit ist vor der Aktivierung gegen andere Anbindungen abzugleichen.
Gleiche ack-Rückmeldung ist nur Backend-Beleg. Gerätebeleg setzt dokumentierte Herkunft voraus.
Unbekannte Rohcodes, Hersteller-Modellnamen oder vermeintliche native Fristen werden nicht geraten.

## Tatsächlicher Prüfstand

Shelly 12.1.1, hm-rpc 4.2.4, hmip 4.1.0, Hue 3.17.4, Philips Air 2.4.0 sowie Tradfri 3.1.3,
Matter 1.3.1 und Zigbee 3.5.5 wurden anhand öffentlicher Backendverträge und synthetischer Fälle geprüft.
Keine Kombination aus echtem Gerät, Firmware und Transport wurde hier zertifiziert. CCU und Cloud
sowie Tradfri/Matter/Zigbee bleiben getrennte Profile. Philips Air verwendet modellabhängige benannte
Stufen; rohe D-Codes, nicht belegte Einheiten und problematische Timer sind keine generische Freigabe.
Hue-Lichtwerte werden nur bei passender Quelle logarithmisch in Lux umgerechnet. Native Wochenpläne
werden nicht geschrieben, sichere native Ablauffristen werden nicht behauptet.

Für reale Freigabe Modell, Firmware, Backendversion und Transport privat dokumentieren. Erst lesend
prüfen, anschließend nur ausdrücklich freigegebene Aktoren mit gesichertem Rückweg übernehmen.
Erfolgreichen Befehl, Gerätemeldung, Handbedienung, Timeout und Wiederverbindung getrennt beobachten.
Details und Quellen: [Kompatibilitätsmatrix](compatibility.md), [englischer SDK-Vertrag](integration-sdk.md).
## Quellen und Heizprofil-Transport im Entwicklungsstand

Der aktuelle Quellstand ergänzt ausführbare Leseanschlüsse sowie die SDK-Exporte
`HmipSessionSource` und `HmipNativeEndpoint`. Die vorhandene Herstellersitzung wird
wiederverwendet. Eine gepflegte Backend-Erweiterung muss die Nachrichten registrieren;
installierte Fremdadapter werden nicht verändert. Ein Wochenprofil allein belegt keinen
absoluten einmaligen Ablauf. Ohne echten Geräte-/Servernachweis bleibt die Steuerung
gesperrt. Details: [Quellenverbindungen](connections.md).

## Passives HmIP-Lesen im Entwicklungsstand nach Beta 9

`hmipPassiveConnection` erzeugt eine gewöhnliche `state-map`-Verbindung aus
ausdrücklich ausgewählten Datenpunkten des vorhandenen HmIP-Adapters. Es gibt
keine zusätzlichen REST-Aufrufe, Backend-Nachrichten, Anmeldungen oder einen
Cloud-Ersatzweg. Der Herstelleradapter wird nicht verändert oder neu gestartet.
Ein vollständiges anonymes Beispiel steht unter
[examples/hmip-passive.json](../examples/hmip-passive.json).

Pro Feld werden Instanz, Datenpunkt, Typ, Einheit, Grenzen und optionale
Identitäts-/Erreichbarkeitsbedingungen angegeben. `stateIds` mit `aggregate`
ermöglicht vollständige Maximalwert- oder Boolesche Zusammenfassungen. Alle
beteiligten Werte müssen gültig sein. Prozentwerte werden nur mit belegter Einheit
umgerechnet; Fristen bleiben konfigurierbar und sind keine Aktualisierungsgarantie.

Der ursprüngliche bestätigte Empfangszeitpunkt (`ts`) bleibt der Frischenachweis,
der Änderungszeitpunkt (`lc`) der Ereigniszeitpunkt. Ein lokaler Abruf und der
Verbindungsstatus frischen nichts auf. Fehlende, unbestätigte oder alte Werte bleiben
unbekannt; sie lösen keine Cloudabfrage aus. `activeProfile` ist nur die Profilkennung,
kein vollständiger Wochenplan und keine Freigabe zur Aktorübernahme.

Die bisherige REST-Leseverbindung muss deaktiviert oder ersetzt werden. Insbesondere
ist `readOnlyHmipPort` zwar gegen Aktorbefehle geschützt, aber **nicht passiv**.
Der erzeugte Quellenentwurf ist mit dem vorhandenen Beta-9-Schema nutzbar. Der neue
SDK-Export und die Wetterkorrektur werden erst mit einem späteren Softwareupdate
Bestandteil des laufenden Adapters; veröffentlichte Beta-9-Pakete bleiben unverändert.

Die Wetterkorrektur im selben Entwicklungsstand prüft die ausgewählten Punkte
und jeden zugehörigen Empfangsbeleg. Änderungen an ungenutzten Punkten blockieren
die Auswahl nicht mehr. Bei `forecast.points.timestamps` belegt ein Zeitstempel den
ganzen Punkt, zwei stehen in der Reihenfolge Minimum/Maximum, drei in der Reihenfolge
Gültigkeitszeit/Minimum/Maximum. Eigene Konfigurationen müssen diese Reihenfolge
einhalten. Die älteste ausgewählte Bestätigung bleibt erhalten; ein Zeitfensterwechsel
erzeugt keinen neuen Messbeleg. Stille Änderungen, rückwärts laufende oder zukünftige
Empfangszeiten werden nicht als gültig übernommen.

## Zusätzliche passive Nachweise nach Beta 10

Ein unveränderter Messwert kann alt aussehen, obwohl der Herstelleradapter ihn
erneut empfangen hat. `attachHmipEvidence` beobachtet ausschließlich ohnehin
erfolgende `home/getCurrentState`-Antworten der vorhandenen Sitzung. Die
Registrierung, das Lesen des Caches und Fehler lösen keine Anfrage aus.
Ein Empfangsbeleg gilt nur für genau den ausgewählten Datenpunkt, seinen Wert
und seine gespeicherte Version. Widersprüchliche oder fehlende Werte bleiben
gesperrt; Mess- und Aktorzustände werden nicht überschrieben.

`hmipBatchReceiptId` liefert den Metadaten-Datenpunkt. Die optionale
`receipts`-Zuordnung von `hmipPassiveConnection` bindet jeden Mess- und
Identitätswert ausdrücklich daran. Eine Antwort erzeugt höchstens einen
gebündelten Metadaten-Eintrag. Der ursprüngliche Empfangszeitpunkt bleibt
erhalten; erneutes Cache-Lesen und Verbindungsstatus verlängern keine Frist.
Das [SDK-Beispiel](integration-sdk.md) beschreibt Registrierung und Lebenszyklus.
Die Einbindung in den Herstellerprozess muss gezielt vorbereitet und später
installiert werden. Sie erfolgt nicht automatisch durch die Konfiguration.

`passiveFileContext` ergänzt einen separat betriebenen Dateileser um Anwesenheit,
einzeln belegte Personenscans, Lichtsignatur, Raumnutzung und Kalender. Gültige
Abwesenheit benötigt einen erfolgreichen vorhandenen Scan. Fehlende Daten
bedeuten unbekannt. Kalenderabruf, Scan und Quellenbericht behalten ihre eigenen
Zeitstempel. Der Dateileser muss zusammenpassende Zustands-/Berichtsstände
prüfen und seine Eingabeverzeichnisse ausschließlich lesend einbinden.
Die [Prüfnachweise](verification/passive-recovery.md) unterscheiden Vorbereitung,
isolierten Test und noch ausstehenden Einbau.
## Passive Veröffentlichungsnachweise nach Beta 11

Das SDK ergänzt `createHmipPublicationEvidence`. Die gepflegte Herstelleranbindung
registriert den Beobachter vor ihrer normalen Initialisierung. `beginSnapshot()`
markiert einen ohnehin ausgeführten Abruf, `received(antwort)` dessen echte
Antwort und `applied()` die abgeschlossene Veröffentlichung der ioBroker-Werte.
Es wird kein zusätzlicher Abruf gestartet. Bestehende Geräte-/Gruppenereignisse
werden mit `event(ereignis)` nach demselben Ablauf beobachtet. Ein überholter Abruf
darf neuere Push-Werte nicht überschreiben. Empfangszeit, Veröffentlichungszeit und
Version des exakten Datenpunkts bleiben getrennt; Teilmeldungen frischen keine
anderen Felder auf. Der Beobachter schreibt ausschließlich begrenzte Metadaten.

`inspectLightRestartSafety` bereitet eine Neustartabnahme vor und führt nichts aus.
Eine Laufzeitbegrenzung muss zusammen mit einer neuen automatischen Einschaltung
geräteseitig installiert und physisch geprüft sein. Ein nach Neustart beobachtetes
EIN begründet keine automatische Zuständigkeit; alte Befehle werden nicht abgespielt.
Die vollständigen Verträge stehen in [Integration SDK](integration-sdk.md) und
[Regelverhalten](policy-parity.md).

## Ventil-Prozentwerte und Frischeprüfung nach Beta 12

`HmipPublicationField.publicationValue` ist standardmäßig `identity`. Die neue,
ausdrückliche Auswahl `fractionToPercent` gilt ausschließlich für kanonische
Geräte-Ventilpositionen. Sie multipliziert einen endlichen Rohwert von 0 bis 1
mit 100 und verlangt danach den exakten bestätigten ioBroker-Prozentwert samt
passender Zustandsversion. Kein Runden, Abschneiden oder Übernehmen eines
unpassenden Cache-Wertes. Die Umrechnung der Herstellerpublikation muss vorher
geprüft und einschließlich ihrer Kanaldefinition versionsgebunden abgesichert
sein. Bereits anders veröffentlichende Hersteller behalten `identity`.

Der Beleg enthält den veröffentlichten Prozentwert. Eine Verbraucherverbindung
kann diesen mit `scale: 0.01` wieder als Anteil lesen; das ersetzt keinen
Herstellerbeleg. Das vollständige Beispiel steht im [englischen SDK-Vertrag](integration-sdk.md).
Die Erweiterung ist eine Entwicklungskorrektur; sie installiert sich nicht selbst
in einen laufenden Herstelleradapter.

Die Dreiminutenfrist ist eine Anforderung und kein zugesichertes Push-Intervall.
Messwerte, Kontakte, Einstellungen und Erreichbarkeitsnachweise getrennt prüfen.
Nur neue feldbezogene Empfangszeiten zählen als Meldung; wiederholtes Cache-Lesen,
Metadaten-Schreiben und Online-Status erzeugen keine Frische. Kurze Beobachtungen
und dazwischen möglicherweise übersprungene Meldungen liefern keine garantierte
obere Intervallgrenze. Unterschiedliche begründete Fristen können über getrennte
passive Verbindungen mit ausdrücklich gesetztem `maxAgeMs` vorbereitet werden.
Es gibt keine automatische Fristverlängerung. Die [Prüfung und ihre Grenzen](verification/hmip-percent-freshness.md)
unterscheiden Softwarekorrektur, Entwurf und unveränderte laufende Installation.

## Feldfristen und Leserdiagnosen nach Beta 13

`hmipPassiveConnection.fields[].maxAgeMs` legt die Frist eines einzelnen
Ausgabewerts fest. Jeder Eintrag unter `guards[]` hat eine eigene optionale
`maxAgeMs`-Frist; ohne Angabe gilt die Verbindungsfrist. Ein länger nutzbarer
Messwert verlängert seine Erreichbarkeitsprüfung nicht. Auch Schutzwerte benötigen
einen passenden, bestätigten und rechtzeitig empfangenen Nachweis. Alle Mitglieder
einer Zusammenfassung müssen ihre Frist erfüllen. Das korrigiert die bisher
fehlende Altersprüfung zusätzlicher Schutzwerte.

Die Grenzen sind ausdrücklich gewählte Entscheidungstoleranzen, keine zugesagten
Herstellerintervalle. Einstellungen bleiben zuletzt gemeldete Einstellungen.
Ein längerer Grenzwert beweist weder eine neue Messung noch eine lückenlose
Verbindung. Kontakte und Erreichbarkeit benötigen ihre eigenen Nachweise;
ein Online-Status oder wiederholtes Cache-Lesen ersetzt diese nicht.
Die Fristen nachgelagerter Gerätebindungen müssen zur gewählten Ausgabe passen.
Beispiele und genaue JSON-Felder stehen im [englischen Vertrag](integration-sdk.md#per-field-freshness-and-passive-reader-diagnostics-development-after-beta-13).

Die Statusabfrage zeigt unter `sourceEvidence` getrennt: akzeptiert, Meldung
veraltet, Schutzwert veraltet, Nachweis fehlt und Voraussetzungen nicht erfüllt.
`reportedValue`/`reportedAt` sind ausschließlich Diagnosewerte. Abgelaufene
Steuereingaben bleiben unbekannt. `sourceInputDiagnostics` zeigt bereinigte
Lesefehler je Eingang. Ein einzelner fehlgeschlagener Datenbanklesevorgang sperrt
abhängige Ausgaben und Zusammenfassungen; unabhängige Werte bleiben verfügbar.

Der optionale Rückruf `HmipEvidencePort.error(code)` unterscheidet Uhrfehler,
Metadatenschreibfehler, Kapazitätsgrenzen, zu späte Veröffentlichung sowie
Zeitüberschreitungen und sonstige Fehler beim lokalen Lesen. Keine Rohfehler oder
Geheimnisse werden weitergereicht. Ein fehlgeschlagenes Metadatenschreiben bleibt
für den nächsten normalen Durchlauf vorgemerkt, ohne sofortige Wiederholschleife.
Der vorbereitete Herstellerleser verwirft alte Nachweise auch bei einer neuen
Initialisierung mit demselben API-Objekt und ordnet alte/neue Metadatenschreibvorgänge.
Einbau und Aktivierung sind getrennte Wartungsaufgaben; die Erweiterungen starten
keinen Dienst und erzeugen keine Herstellerabfrage.

## Begrenzte Zustandsgültigkeit nach Beta 14 (Entwicklung)

Unveränderte Sollwerte, Profile, Fenstermeldungen, Gruppenidentität und
Erreichbarkeit können ausdrücklich begrenzt weiter gelten. Dafür sind der genaue
Feldempfang, dieselbe Sitzung und fortlaufend beobachtete eingehende Frames des
bestehenden Herstellersockets erforderlich. Ein Nachweis vor Beginn der
Socketbeobachtung genügt nicht. Bei vollständigen Antworten muss bereits die
zugehörige Anfrage nach Beginn dieser Beobachtung gestartet worden sein.

`createHmipDeliveryEvidence` beobachtet ausschließlich vorhandene Übertragungen.
Der Host muss Socketwechsel und verspätete Rückmeldungen unterscheiden. Nach
Unterbrechung wird eine neue Sitzung mit neuen Feldnachweisen benötigt. Maximal
25 Sekunden Sendepause und eine ausdrücklich festgelegte Haltefrist begrenzen
die Gültigkeit. Ein Prozess-Heartbeat oder erneutes lokales Lesen genügt nicht.
Temperatur-, Feuchte- und Ventilmesswerte können diese Ausnahme nicht verwenden.
Ihr echtes Empfangsalter wird weiterhin geprüft.

`reportedAt` bezeichnet weiter den Feldempfang; `verifiedAt` kann bei ausdrücklich
gehaltenen Zuständen die belegte Verbindungskontinuität bezeichnen. Fehlende
Nachweise bleiben unbekannt. Die neue Leserfassung und passende Konfiguration
müssen gemeinsam abgenommen werden; ein alter laufender Leser unterstützt den
neuen Nachweis nicht. [Details und Grenzen](verification/passive-state-continuity.md).
