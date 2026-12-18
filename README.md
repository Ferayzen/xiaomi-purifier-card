# Xiaomi Luftreiniger für Home Assistant

Eine kompakte Dashboard-Karte für Xiaomi-Luftreiniger, die über Xiaomi Home eingebunden sind. Antippen öffnet die Steuerung und die Messwerte in einem Dialog.

Die Zurück-Navigation schließt zuerst den geöffneten Dialog. Beim nächsten Zurück gelangst du zur vorherigen Seite.

Ein Klick auf einen Wert in der Detailansicht öffnet die Home-Assistant-Seite **Verlauf** mit der zugehörigen Entität vorausgewählt.

![Kompakte Kachel und Detailansicht mit Beispieldaten](docs/preview.svg)

## Installation

### Mit HACS

1. In HACS nach **Xiaomi Luftreiniger** suchen und die Karte herunterladen. Anschließend das Dashboard neu laden.
2. Im Dashboard **Bearbeiten → Karte hinzufügen → Nach Karte → Xiaomi Luftreiniger** wählen und das Gerät auswählen.

Die Luftreiniger müssen bereits über die [Xiaomi-Home-Integration](https://github.com/XiaoMi/ha_xiaomi_home) eingerichtet sein.

### Bestehende Karten aktualisieren

Öffne in Home Assistant die YAML-Konfiguration deiner **Xiaomi Luftreiniger**-Karten und ändere `type: custom:xiaomi-purifier-card` zu `type: custom:xiaomi-home-purifier-card`. Speichere das Dashboard und lade es neu. Der neue Typ vermeidet die Namenskollision mit [nemke/xiaomi-purifier-card](https://github.com/nemke/xiaomi-purifier-card). Der Dateiname und die Ressourcen-URL bleiben gleich.

### Manuell

1. `xiaomi-purifier-card.js` nach `config/www/xiaomi-purifier-card/` kopieren.
2. In Home Assistant unter **Einstellungen → Dashboards → Ressourcen** die URL `/local/xiaomi-purifier-card/xiaomi-purifier-card.js` als **JavaScript-Modul** registrieren.
3. Im Dashboard **Bearbeiten → Karte hinzufügen → Nach Karte → Xiaomi Luftreiniger** wählen. Das gewünschte Gerät im Feld **Xiaomi-Luftreiniger** auswählen und speichern. Unter **Anzeigename** kann ein kürzerer Kartenname angegeben werden.

Die Geräteauswahl unterstützt `zhimi.airp.mb5` und `xiaomi.airp.mb6` aus der Xiaomi-Home-Integration. Die Karte ermittelt die aktiven Entitäten über das Home-Assistant-Geräteregister. In YAML genügt dieselbe Geräte-ID:

```yaml
type: custom:xiaomi-home-purifier-card
device: DEINE_HOME_ASSISTANT_GERAETE_ID
name: Luftreiniger EG  # optional
```

### Manuelle Zuordnung

Bestehende Karten mit einer expliziten Entitätsliste funktionieren weiterhin. Dieses Format ist auch für manuelle Zuordnungen verfügbar.

```yaml
type: custom:xiaomi-home-purifier-card
name: Luftreiniger EG
entity: fan.beispiel_luftreiniger
modes:
  auto: Automatisch
  sleep: Schlaf
  manual: Manuell
entities:
  favorite: select.beispiel_favoritenstufe
  temperature: sensor.beispiel_temperatur
  pm25: sensor.beispiel_pm25
  humidity: sensor.beispiel_luftfeuchte
  hcho: sensor.beispiel_formaldehyd
  pm1: sensor.beispiel_pm1
  pm10: sensor.beispiel_pm10
  air_quality: sensor.beispiel_luftqualitaet
  filter_life: sensor.beispiel_filterzustand
  filter_left: sensor.beispiel_filter_restlaufzeit
  filter_used: sensor.beispiel_filter_betriebszeit
  rpm: sensor.beispiel_motordrehzahl
  fault: sensor.beispiel_geraetefehler
  display: switch.beispiel_display
  brightness: select.beispiel_displayhelligkeit
  sound: switch.beispiel_signalton
  child_lock: switch.beispiel_kindersicherung
  uv: switch.beispiel_uv
```

`entity` gehört zur Domain `fan`. Die drei Werte unter `modes` müssen den von der Entität gemeldeten `preset_modes` entsprechen. Für `entities.favorite` unterstützt die Karte sowohl `number` (MB5) als auch `select` (MB6). Ihre Optionen bestimmen die Schritte des Reglers. Der Regler ist aktiv, sobald das Gerät im Modus **Manuell** läuft.

Die übrigen Entitäten sind optional. Für einen MB5 kann zum Beispiel `ionizer: switch.beispiel_ionisator` ergänzt und können `hcho`, `pm1`, `pm10`, `air_quality`, `display` und `uv` weggelassen werden. Die Karte zeigt die von Home Assistant gemeldeten Messwerte und Einheiten.

## Lizenz

[MIT](LICENSE)
