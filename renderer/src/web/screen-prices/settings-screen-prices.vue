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
    <div class="mb-1 text-lg">{{ t(":runes") }}</div>
    <div class="mb-2 italic text-gray-500">{{ t(":runes_help") }}</div>
    <ui-checkbox v-model="widget.showRunes" class="mb-2">{{
      t(":show_runes")
    }}</ui-checkbox>
    <div v-if="widget.showRunes" class="mb-8">
      <div class="mb-2 flex gap-2">
        <select
          v-model="widget.runeProfile"
          class="w-32 rounded bg-gray-900 px-1"
        >
          <option v-for="(item, i) in widget.runeProfiles" :key="i" :value="i">
            {{ item.name }}
          </option>
        </select>
        <input
          v-model="profile.name"
          class="w-32 rounded bg-gray-900 px-1"
          :placeholder="t(':profile_name')"
        />
        <button class="btn" @click="addProfile">
          {{ t(":profile_new") }}
        </button>
        <button
          v-if="widget.runeProfiles.length > 1"
          class="btn"
          @click="removeProfile"
        >
          {{ t(":profile_delete") }}
        </button>
      </div>
      <div class="flex flex-wrap gap-1">
        <button
          v-for="rune in RUNES"
          :key="rune"
          class="rounded border bg-gray-900 px-1 capitalize"
          :class="RATING_STYLE[profile.ratings[rune] ?? 'neutral']"
          @click="rateNext(rune)"
          @mouseenter="pointed = rune"
        >
          {{ rune }}
        </button>
      </div>
      <div class="mt-1 flex gap-3">
        <span
          v-for="rating in RUNE_RATINGS"
          :key="rating"
          :class="RATING_STYLE[rating]"
          >{{ t(`:rune_${rating}`) }}</span
        >
      </div>
      <div class="mt-1 h-12 text-gray-400">
        <template v-if="pointed"
          ><span class="capitalize">{{ pointed }}</span> :
          {{ t(`:effect_${pointed}`) }}</template
        >
      </div>
    </div>
    <div class="mb-1 text-lg">{{ t(":taken_title") }}</div>
    <div class="mb-2 italic text-gray-500">{{ t(":taken_help") }}</div>
    <ui-checkbox v-model="readClientLog">{{ t(":read_log") }}</ui-checkbox>
    <div class="mb-8 mt-1 break-words text-gray-500">
      <template v-if="readClientLog && isLogRead">
        <div v-if="!logFile" class="text-red-400">{{ t(":log_missing") }}</div>
        <template v-else>
          <div>{{ t(":log_file", [logFile]) }}</div>
          <div>{{ t(zoneSeed ? ":log_map_known" : ":log_map_unknown") }}</div>
        </template>
      </template>
    </div>
    <div class="mb-1 text-lg">{{ t(":rumours") }}</div>
    <div class="mb-2 italic text-gray-500">{{ t(":rumours_help") }}</div>
    <div class="flex flex-wrap gap-1">
      <button
        v-for="rumour in RUMOURS"
        :key="rumour.id"
        class="rounded border bg-gray-900 px-1"
        :class="RATING_STYLE[ratingOf(rumour)]"
        @click="widget.rumourRatings[rumour.id] = nextRating(ratingOf(rumour))"
        @mouseenter="pointedRumour = rumour.id"
      >
        {{ rumour.text }}
      </button>
    </div>
    <div class="mb-6 mt-1 h-12 text-gray-400">
      {{ pointedRumour && t(`:rumour_${pointedRumour}`) }}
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
import { computed, ref, watch } from "vue";
import { AppConfig } from "@/web/Config";
import { useClientLog } from "@/web/client-log/client-log";
import { useI18nNs } from "@/web/i18n";
import UiCheckbox from "@/web/ui/UiCheckbox.vue";
import UiRadio from "@/web/ui/UiRadio.vue";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";
import {
  _configModelValue,
  configModelValue,
  configProp,
  findWidget,
} from "../settings/utils";
import { RUMOURS, type Rumour } from "./rumours";
import { RUNES } from "./runeshapes";
import {
  defaultTiers,
  PRICE_SOURCES,
  resetKeyFor,
  RUNE_RATINGS,
  type PriceTier,
  type RuneRating,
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
  {
    translationKey: "screen_prices.reset_key",
    config: _configModelValue(widget.value, "resetRunesKey"),
  },
]);

// Someone who changes the first key expects the second one to go with it
watch(
  () => widget.value.expeditionKey,
  (key, oldKey) => {
    const oldResetKey = resetKeyFor(oldKey);
    if (oldResetKey && widget.value.resetRunesKey === oldResetKey) {
      widget.value.resetRunesKey = resetKeyFor(key) ?? oldResetKey;
    }
  },
);

const RATING_STYLE: Record<RuneRating, string> = {
  neutral: "border-gray-600 text-gray-500",
  great: "border-teal-400 text-teal-400",
  good: "border-green-500 text-green-500",
  bad: "border-red-500 text-red-500",
};

const pointed = ref<string | null>(null);

const pointedRumour = ref<string | null>(null);

const readClientLog = configModelValue(() => props.config, "readClientLog");
/** as saved, while the one above can be changed but not saved yet */
const isLogRead = computed(() => AppConfig().readClientLog);
const { logFile, zoneSeed } = useClientLog();

const profile = computed(
  () => widget.value.runeProfiles[widget.value.runeProfile],
);

function rateNext(rune: string) {
  const { ratings } = profile.value;
  ratings[rune] = nextRating(ratings[rune] ?? "neutral");
}

function nextRating(rating: RuneRating): RuneRating {
  const at = RUNE_RATINGS.indexOf(rating);
  return RUNE_RATINGS[(at + 1) % RUNE_RATINGS.length];
}

function ratingOf({ id, rating }: Rumour): RuneRating {
  return widget.value.rumourRatings[id] ?? rating;
}

function addProfile() {
  const { name, ratings } = profile.value;
  widget.value.runeProfiles.push({
    name: `${name} 2`,
    ratings: { ...ratings },
  });
  widget.value.runeProfile = widget.value.runeProfiles.length - 1;
}

function removeProfile() {
  widget.value.runeProfiles.splice(widget.value.runeProfile, 1);
  widget.value.runeProfile = 0;
}

function setMin(tier: PriceTier, e: Event) {
  const input = e.target as HTMLInputElement;
  const min = parseFloat(input.value);
  if (min >= 0) tier.min = min;
  input.value = String(tier.min);
}
</script>
