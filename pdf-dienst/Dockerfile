# PDF-Dienst für "Mit KI bewerben": Gotenberg (LibreOffice + Chromium) mit den gängigen Word-Schriften.
# Word -> PDF:   POST /forms/libreoffice/convert   (Datei im Feld "files")
# Webseite -> PDF (für Anzeigen, die nur per JavaScript laden): POST /forms/chromium/convert/url
#
# Bauen und lokal starten (Port 3001, damit 3000 für die Webseite frei bleibt):
#   docker build -t stellen-scan-pdf pdf-dienst
#   docker run --rm -d --name stellen-scan-pdf -p 3001:3000 stellen-scan-pdf
FROM gotenberg/gotenberg:8

USER root

# Microsoft Core Fonts (Arial, Times New Roman, Georgia, Verdana …) aus contrib, Lizenz wird beim Bau bestätigt;
# Carlito/Caladea sind maßgleich zu Calibri/Cambria (gleiche Zeilen- und Seitenumbrüche), dazu verbreitete freie Schriften.
RUN sed -i 's/^Components: main$/Components: main contrib/' /etc/apt/sources.list.d/debian.sources 2>/dev/null || \
      sed -i 's/ main$/ main contrib/' /etc/apt/sources.list; \
    echo "ttf-mscorefonts-installer msttcorefonts/accepted-mscorefonts-eula select true" | debconf-set-selections && \
    apt-get update && \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      ttf-mscorefonts-installer fonts-crosextra-carlito fonts-crosextra-caladea fonts-liberation fonts-liberation2 \
      fonts-dejavu fonts-open-sans fonts-roboto fonts-lato fonts-noto-core && \
    rm -rf /var/lib/apt/lists/*

# Aptos (Office-Standard seit 2023) ist nicht frei. Lato ist unter den freien Schriften am nächsten an Aptos
# (gemessen an deutschem Brieftext: Breite +3 %, Zeilenhöhe −2 %). Auch Aptos Display und Aptos Narrow werden zu Lato.
RUN printf '%s\n' \
      '<?xml version="1.0"?>' '<!DOCTYPE fontconfig SYSTEM "fonts.dtd">' '<fontconfig>' \
      '  <alias binding="same"><family>Aptos</family><prefer><family>Lato</family></prefer></alias>' \
      '  <alias binding="same"><family>Aptos Display</family><prefer><family>Lato</family></prefer></alias>' \
      '  <alias binding="same"><family>Aptos Narrow</family><prefer><family>Lato</family></prefer></alias>' \
      '</fontconfig>' > /etc/fonts/conf.d/30-aptos.conf && \
    fc-cache -f

USER gotenberg
