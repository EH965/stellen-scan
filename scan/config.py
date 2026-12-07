"""Filter und Einstellungen für den Stellen-Scan.

Alles, was man ohne Programmierkenntnisse anpassen will, steht hier.
"""
import re

# Wie alt eine Stelle höchstens sein darf, damit sie gemeldet wird (Tage).
# Der Scan läuft alle 3 Tage; 4 Tage Puffer, falls ein Lauf später startet.
MAX_AGE_DAYS = 4

# Stellen ohne Datum werden gemeldet, wenn sie neu auftauchen. Stellen mit Datum,
# die älter sind, nur dann, wenn sie höchstens so alt sind (z. B. neue URL).
MAX_AGE_NEW_URL_DAYS = 14

# Absender und Empfänger der Mail
MAIL_FROM = "Stellen-Scan <jobs@maps-ai.site>"
MAIL_TO = ["eh@selfsupport.de"]

# Firmen, die ausdrücklich nicht gemeldet werden sollen
EXCLUDED_COMPANIES = re.compile(r"quantum systems|\bmbda\b|\bknds\b|krauss-maffei wegmann", re.I)

# Personaldienstleister, Zeitarbeit, Vermittler (vor allem für Arbeitsagentur-Treffer)
AGENCY_PATTERN = re.compile(
    r"ferchau|hays|rocket engineering|\byer\b|personal|zeitarbeit|randstad|adecco|manpower|"
    r"brunel|amadeus fire|orizon|tempton|dis ag|akka|alten|bertrandt services|piening|"
    r"jobactive|gulp|solcom|etengo|recruit|headhunt|executive|consult(ing)? gmbh|"
    r"engineering people|\barts\b|tecosim|steneg|ingenieurdienstleist|"
    r"ts personal|trenkwalder|dekra arbeit|expertum|timepartner|i\.k\. hofmann|"
    r"office people|persona service|aventa|jobs in time|actief|kelly services|"
    r"denergies|truva",
    re.I,
)

# ---------- Titel-Filter ----------
# Positiv: Maschinenbau, Konstruktion, Strukturen, Mechatronik, Produktentwicklung
TITLE_INCLUDE = [
    (r"konstrukt", 3),
    (r"mechanical|mechanik(?!er)|maschinenbau", 3),
    (r"(?<!infra)(struktur|structur)|airframe|aerostructure", 3),
    (r"design engineer|designingenieur|product design", 3),
    (r"produktentwickl|product development engineer", 2),
    (r"mechatronik(-| )?ingenieur|mechatronics engineer|mechatronik-entwickl|ingenieur mechatronik", 3),
    (r"entwicklungsingenieur|development engineer", 1),
    (r"composite|cfk|cfrp|faserverbund|leichtbau|lightweight", 3),
    (r"\bfem\b|berechnung|stress engineer|structural analysis|simulation engineer|festigkeit", 2),
    (r"propulsion|fluid systems|mechanism|ground systems|ground support|\bgse\b", 2),
    (r"\bcad\b|catia|solidworks|creo|\bnx\b", 2),
    (r"hardware engineer|robotics engineer|robotik(-| )?ingenieur|integration engineer|integrationsingenieur", 1),
    (r"versuchsingenieur|test engineer|testingenieur|aerodynami|thermal engineer", 1),
    (r"ingenieur|engineer", 0),
]

# Negativ: alles, was nicht passt
TITLE_EXCLUDE = re.compile(
    r"werkstudent|working student|studentische|student\b|praktik|intern\b|internship|thesis|"
    r"abschlussarbeit|masterarbeit|bachelorarbeit|ausbildung|azubi|auszubildend|duales studium|"
    r"dual study|\bdual\b|trainee|doktorand|\bphd\b|postdoc|ferienjob|minijob|aushilfe|"
    r"vertrieb|\bsales\b|account manager|key account|business development|einkauf|einkäufer|"
    r"buyer|procurement|purchas|recruit|talent|\bhr\b|human resources|people partner|personal(referent|sachbearb)|"
    r"finance|financ|controlling|controller|accountant|buchhalt|steuerberat|steuerfach|\btax\b|marketing|"
    r"communication|kommunikation|legal|jurist|anwalt|compliance|assistant|assistenz|office|sekretär|"
    r"software|developer|devops|\bit[- ]|\bit\b|informatik|data scien|data engineer|machine learning|"
    r"\bml\b|\bai\b|cyber|\bsap\b|frontend|backend|full.?stack|cloud|nexthink|"
    r"elektronik(?!.*mechan)|electronic|electrical|elektrotechn|elektrische|elektriker|firmware|embedded|fpga|asic|"
    r"\bpcb\b|\brf\b|hochfrequenz|antenn|radar signal|"
    r"head of|director|vice president|\bvp\b|chief|principal|geschäftsführ|abteilungsleit|"
    r"bereichsleit|teamleit|gruppenleit|(?<!halb)leiter\b|leitung|\bcto\b|\bceo\b|\bcoo\b|"
    r"mechaniker|mechatroniker|techniker|monteur|montagemitarbeit|facharbeiter|schlosser|schwei(ß|ss)|"
    r"lackier|elektroniker|zerspan|\bcnc\b|fertigungsmitarbeit|produktionsmitarbeit|operator|"
    r"lagerist|lager\b|logistiker|fahrer|staplerfahrer|hausmeister|haustechnik|facility|reinigung|"
    r"bauingenieur|bauleit|bauplan|tga\b|\bhls\b|versorgungstechnik|architekt|architect|statiker|tragwerk|"
    r"hochbau|tiefbau|vermess|wasserbau|straßenbau|"
    r"qualitätsprüfer|prüfer\b|inspector|inspekteur|ndt|zfp|"
    r"projektmanager(?!.*(konstrukt|mechan|technik))|program manager|project manager|"
    r"service ?techniker|field service|kundendienst|(?<!ground )support\b|helpdesk|"
    r"technischer redakteur|technical writer|einkaufs|requirements|anforderungsmanag|"
    r"verification|verifikation|quality manager|qualitätsmanag|safety manager|"
    r"\bils\b|in-service|logistic support|configuration management|konfigurationsmanag|"
    r"algorithm|data processing|payload data|guidance|navigation|\bgnc\b|autopilot|controls? engineer|"
    r"regelungstechn|service engineer|optical|optik(?!.*mechan)|microwave|mikrowelle|laser|photon|"
    r"electrician|technician|supplier|quality|qualität|product assurance|\bdata\b|programmier|\bcam\b|"
    r"infrastructure|infrastruktur|ground segment|operations engineer|betriebsingenieur",
    re.I,
)

SENIOR_PATTERN = re.compile(r"senior|\bsr\.?\b|lead|expert|experte|staff\b|architekt", re.I)

# ---------- Ort-Filter ----------
# Erreichbar in ca. 25 Minuten mit dem Auto von Neubiberg
LOCATION_OK = re.compile(
    r"m(ü|ue|u)nchen|munich|neubiberg|ottobrunn|riemerling|taufkirchen|unterhaching|oberhaching|"
    r"putzbrunn|hohenbrunn|brunnthal|hofolding|grasbrunn|haar\b|feldkirchen|aschheim|dornach|"
    r"parsdorf|vaterstetten|baldham|ismaning|unterf(ö|oe)hring|garching|kirchheim|heimstetten|"
    r"sauerlach|deisenhofen|unterbiberg|perlach|"
    r"\b80\d{3}\b|\b81\d{3}\b|\b82008\b|\b82024\b|\b82041\b|\b85521\b|\b85579\b|\b85640\b|"
    r"\b85662\b|\b85630\b|\b85540\b|\b85622\b|\b85609\b|\b85599\b|\b85591\b|\b85737\b|\b85774\b|"
    r"\b85748\b|\b85649\b|\b85551\b|\b82054\b",
    re.I,
)
# Grenzfälle: werden gemeldet, aber markiert
LOCATION_BORDER = re.compile(
    r"planegg|martinsried|gr(ä|ae)felfing|pullach|gr(ü|ue)nwald|poing|oberschlei(ß|ss)heim|"
    r"unterschlei(ß|ss)heim|eching|hallbergmoos|holzkirchen|otterfing|zorneding|kirchseeon|"
    r"neuried|krailling|kirchdorf|dietramszell",
    re.I,
)
# Wenn nur diese Orte genannt sind: zu weit
LOCATION_FAR = re.compile(
    r"gilching|oberpfaffenhofen|we(ß|ss)ling|manching|augsburg|ingolstadt|dachau|freising|erding|"
    r"f(ü|ue)rstenfeldbruck|starnberg|germering|puchheim|vils|84416|donauw(ö|oe)rth|immenstaad|"
    r"ulm\b|kiel|bremen|hamburg|berlin|friedrichshafen|stuttgart|kassel|oberkochen|"
    r"wedel|pforzheim|n(ü|ue)rnberg|nuremberg|toulouse|paris|madrid|getafe|london|stevenage|"
    r"filton|les mureaux|vernon|lampoldshausen|backnang|lauf|rosenheim|kaufbeuren|landsberg",
    re.I,
)
# Remote/Deutschland ohne Ort: akzeptieren
LOCATION_GENERIC = re.compile(r"^\s*$|remote|germany|deutschland|bavaria|bayern|hybrid|standorte|locations", re.I)

# ---------- Arbeitsagentur-Suche (Entdecken neuer Firmen) ----------
AA_CENTER = "Neubiberg"
AA_RADIUS_KM = 25          # Suchradius
AA_MAX_KM_OK = 20          # bis hier "passt"
AA_MAX_KM_BORDER = 26      # bis hier "Grenzfall"
AA_ROLES = [
    "Konstrukteur",
    "Konstruktionsingenieur",
    "Entwicklungsingenieur Mechanik",
    "Entwicklungsingenieur Maschinenbau",
    "Mechanical Engineer",
    "Design Engineer",
    "Maschinenbauingenieur",
    "Ingenieur Mechatronik",
    "Strukturingenieur",
    "Leichtbau Ingenieur",
    "Composite Engineer",
    "Produktentwicklung Ingenieur",
    "Entwicklungsingenieur",
    "Ingenieur Luft- und Raumfahrt",
    "Robotik Ingenieur",
]
# Die Schnittstelle kennt nur bestimmte Werte für "veröffentlicht seit" (7 und 14 funktionieren,
# 3 wird ignoriert). Darum 7 Tage abfragen und selbst nach MAX_AGE_DAYS filtern.
AA_DAYS = 7
