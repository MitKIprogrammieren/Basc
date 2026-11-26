"""Regler „Versatz“: schiebt das Etikett auf dem Druckkopf nach links (−) oder rechts (+), in mm."""
from __future__ import annotations

from homeassistant.components.number import NumberEntity, NumberMode
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, UnitOfLength
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import M20Entity


class Versatz(M20Entity, NumberEntity):
    _attr_icon = "mdi:arrow-left-right"
    _attr_entity_category = EntityCategory.CONFIG
    _attr_native_min_value = -20
    _attr_native_max_value = 20
    _attr_native_step = 1
    _attr_native_unit_of_measurement = UnitOfLength.MILLIMETERS
    _attr_mode = NumberMode.BOX

    def __init__(self, d):
        super().__init__(d, "versatz", "Versatz")

    @property
    def native_value(self) -> float:
        return self.drucker.versatz_mm

    async def async_set_native_value(self, value: float) -> None:
        self.drucker.versatz_setzen(round(value))
        self.async_write_ha_state()


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    d = hass.data[DOMAIN][entry.entry_id]
    if d.sprache == "escpos":  # der M20 Pro (TSPL) braucht das nicht
        add([Versatz(d)])
