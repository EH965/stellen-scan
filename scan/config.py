"""Gemeinsame Filter des Workers."""
import re

# Personaldienstleister, Zeitarbeit, Vermittler (vor allem für Arbeitsagentur-Treffer). Beratungsfirmen
# ("... Consulting GmbH") sind keine Vermittler: für Consultants sind sie die Arbeitgeber.
AGENCY_PATTERN = re.compile(
    r"ferchau|hays|rocket engineering|\byer\b|personal|zeitarbeit|randstad|adecco|manpower|"
    r"brunel|amadeus fire|orizon|tempton|dis ag|akka|alten|bertrandt services|piening|"
    r"jobactive|gulp|solcom|etengo|recruit|headhunt|executive search|"
    r"engineering people|\barts\b|tecosim|steneg|ingenieurdienstleist|"
    r"ts personal|trenkwalder|dekra arbeit|expertum|timepartner|i\.k\. hofmann|"
    r"office people|persona service|aventa|jobs in time|actief|kelly services|"
    r"denergies|truva",
    re.I,
)
