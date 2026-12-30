<template>
  <div class="max-w-md p-2">
    <div class="mb-4 rounded bg-gray-700 px-2 py-1">
      <i class="fas fa-info-circle"></i> {{ t(":help") }}
    </div>
    <div class="mb-8 flex flex-col gap-4">
      <HotkeysGeneric :hotkeys="hotkeys" />
    </div>
    <div class="mb-1 text-lg">{{ t(":source") }}</div>
    <div class="mb-2 italic text-gray-500">{{ t(":source_help") }}</div>
    <div class="mb-8 flex gap-4">
      <ui-radio
        v-for="source in PRICE_SOURCES"
        :key="source"
        v-model="widget.priceSource"
        :value="source"
        >{{ source === "both" ? t(":both") : source }}</ui-radio
      >
    </div>
    <div class="mb-1 text-lg">{{ t(":tiers") }}</div>
    <div class="mb-2 italic text-gray-500">{{ t(":tiers_help") }}</div>
    <div class="mb-4 flex flex-col gap-2">
      <div v-for="(tier, i) in widget.tiers" :key="i" class="flex gap-2">
        <input
          v-model="tier.color"
          type="color"
          class="h-6 w-10 rounded bg-gray-900"
        />
        <span>{{ t(":from") }}</span>
        <input
          :value="tier.min"
          type="number"
          min="0"
          step="any"
          class="font-poe w-20 rounded bg-gray-900 px-1 text-center"
          @change="setMin(tier, $event)"
        />
        <span>{{ t(":divines") }}</span>
      </div>
    </div>
    <button class="btn" @click="widget.tiers = defaultTiers()">
      {{ t(":reset") }}
    </button>
  </div>
</template>

<script lang="ts">
export default {
  name: "screen_prices.name",
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import UiRadio from "@/web/ui/UiRadio.vue";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";
import { _configModelValue, configProp, findWidget } from "../settings/utils";
import {
  defaultTiers,
  PRICE_SOURCES,
  type PriceTier,
  type ScreenPricesWidget,
} from "./widget";

const props = defineProps(configProp());

const { t } = useI18nNs("screen_prices");

const widget = computed(() =>
  findWidget<ScreenPricesWidget>("screen-prices", props.config)!,
);

const hotkeys = computed<HotkeySchema[]>(() => [
  {
    translationKey: "screen_prices.expedition_key",
    config: _configModelValue(widget.value, "expeditionKey"),
  },
  {
    translationKey: "screen_prices.ritual_key",
    config: _configModelValue(widget.value, "ritualKey"),
  },
]);

function setMin(tier: PriceTier, e: Event) {
  const input = e.target as HTMLInputElement;
  const min = parseFloat(input.value);
  if (min >= 0) tier.min = min;
  input.value = String(tier.min);
}
</script>
