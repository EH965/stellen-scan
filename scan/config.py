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

# Handelsketten mit Tausenden Filialjobs (Lidl, Rewe, dm ...): die Stellen in Märkten, Filialen und Lagern sind nicht
# unsere Zielgruppe und würden Abruf und Speicher füllen. Bei diesen Firmen bleiben nur Stellen in Zentrale,
# Verwaltung, IT, Technik usw. (siehe saas.trim_store_jobs). Gilt nur für die Firmen hier, nicht allgemein: anderswo
# kann "Verkäufer" genau die gesuchte Stelle sein.
RETAIL_CHAIN = re.compile(
    r"\b(lidl|kaufland|aldi süd|aldi nord|aldi|rewe|penny|netto marken|edeka|tegut|dm-drogerie|dm drogerie|rossmann|"
    r"douglas|tedi|kik|takko|deichmann|primark|fressnapf|obi|hornbach|toom|mediamarkt|media markt|saturn)\b",
    re.I,
)
# Ketten, deren Name auch ein allgemeines Wort oder eine andere Firma sein kann: nur der genaue Firmenname zählt
RETAIL_CHAIN_EXACT = re.compile(r"^(action|hit|globus|toom( baumarkt)?|poco|nkd|new yorker|müller|bauhaus|"
                                r"hornbach|fressnapf|tedi|kik|takko|deichmann)$", re.I)
STORE_JOB = re.compile(
    r"verkäufer|verkaeufer|kassier|kasse\b|filial|marktmitarbeit|mitarbeiter(in)? (im )?(verkauf|markt|frische)|"
    r"aushilf|minijob|mini-job|regal|verräum|warenverr|nachtverr|kommissionier|lagerhelfer|lagermitarbeit|"
    r"lagerist|fachkraft für lagerlogistik|berufskraftfahrer|lkw-fahrer|fahrer\b|reinigungskraft|bäcker|backwaren|"
    r"metzger|fleischer|frischetheke|bedientheke|ausbildung|azubi|schülerpraktikum|ferienjob|"
    r"store manager|shop manager|sales assistant|retail assistant|cashier|stellvertretende?r? (filial|markt)|"
    r"marktleit|bezirksleit|verkaufsleit|drogist|kundenberater(in)? (im )?(markt|filiale)|im verkauf|"
    r"studentenjob|abiturientenprogramm|einzelhandel|abholservice|florist|feinkost|lieferservice|warenausgang|"
    r"wareneingang|logistikzentrum|im lager|lager\b|handelsfachwirt",
    re.I,
)
