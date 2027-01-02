<template>
  <div :class="$style.layer">
    <template v-if="shown">
      <div
        v-for="(mark, i) in shown.marks"
        :key="i"
        :class="[
          shown.type === 'ritual' ? $style.frame : $style.row,
          mark.isLeftOf && $style.leftOf,
          ritual?.status.state === 'checking' && $style.old,
        ]"
        :style="{
          left: `${mark.left}px`,
          top: `${mark.top}px`,
          width: shown.type === 'ritual' ? `${mark.width}px` : undefined,
          height: `${mark.height}px`,
          borderColor: mark.color ?? undefined,
        }"
      >
        <span
          :class="[$style.price, mark.rating && $style[mark.rating]]"
          :style="{
            borderColor: mark.color ?? undefined,
            color: mark.color ?? undefined,
          }"
          ><i v-if="mark.isBest" class="fas fa-star mr-1"></i>{{ mark.text
          }}<i v-if="mark.isUnsure" class="fas fa-exclamation-triangle ml-1"></i
        ></span>
        <span
          v-for="rune in mark.runes"
          :key="rune.name"
          :class="[
            $style.price,
            $style.rune,
            $style[rune.rating === 'taken' ? 'taken_rune' : rune.rating],
          ]"
          ><i v-if="rune.rating === 'bad'" class="fas fa-times mr-1"></i
          ><i v-if="rune.rating === 'taken'" class="fas fa-check mr-1"></i
          >{{ rune.name }}</span
        >
        <span v-if="mark.runeCount" :class="[$style.price, $style.count]">{{
          t("screen_prices.rune_count", [mark.runeCount])
        }}</span>
      </div>
    </template>
    <div
      v-if="ritual"
      :key="ritual.status.state"
      :class="[$style.ritual, $style[ritual.status.state]]"
      :style="{
        left: `${ritual.window.left}px`,
        top: `${ritual.window.top}px`,
        width: `${ritual.window.width}px`,
        height: `${ritual.window.height}px`,
      }"
    >
      <div
        v-if="ritual.status.isNew || ritual.status.text"
        :class="$style.status"
      >
        <div v-if="ritual.status.isNew" :class="$style.new_page">
          <i class="fas fa-check mr-1"></i>{{ t("screen_prices.new_page") }}
        </div>
        <div v-if="ritual.status.text">
          <i
            v-if="ritual.status.state === 'checking'"
            class="fas fa-sync-alt fa-spin mr-1"
          ></i
          >{{ ritual.status.text }}
        </div>
      </div>
    </div>
    <div
      v-if="shown?.type === 'expedition' && shown.taken.length"
      :class="[$style.taken, $style.price]"
    >
      {{ t("screen_prices.taken", [shown.taken.join(", ")]) }}
    </div>
    <div v-if="note" :class="$style.note" class="widget-default-style">
      {{ note }}
    </div>
    <div
      v-else-if="bestElsewhere"
      :class="$style.note"
      :style="{ color: bestElsewhere.color ?? undefined }"
      class="widget-default-style"
    >
      <i class="fas fa-star mr-1"></i>{{ bestElsewhere.text }}
    </div>
  </div>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";
import {
  defaultRuneProfile,
  defaultTiers,
  type ScreenPricesWidget,
} from "./widget";

export default {
  widget: {
    type: "screen-prices",
    instances: "single",
    initInstance: (): ScreenPricesWidget => {
      return {
        wmId: 0,
        wmType: "screen-prices",
        wmTitle: "",
        wmWants: "hide",
        wmZorder: null,
        wmFlags: ["hide-on-focus", "menu::skip"],
        expeditionKey: "F6",
        ritualKey: "F7",
        tiers: defaultTiers(),
        priceSource: "both",
        showRunes: true,
        runeProfiles: [defaultRuneProfile()],
        runeProfile: 0,
        resetRunesKey: "Shift + F6",
        isResetKeyMatched: true,
        rumourRatings: {},
      };
    },
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, nextTick, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { WidgetManager } from "@/web/overlay/interfaces";
import { useScreenPrices } from "./use-screen-prices";

const props = defineProps<{
  config: ScreenPricesWidget;
}>();

const { t } = useI18n();
const wm = inject<WidgetManager>("wm")!;

nextTick(() => {
  props.config.wmWants = "hide";
});

const { shown, note, bestElsewhere, isVisible } = useScreenPrices(
  toRef(props, "config"),
);

const ritual = computed(() =>
  shown.value?.type === "ritual" ? shown.value : null,
);

watch(isVisible, (value) => {
  if (value) {
    wm.show(props.config.wmId);
  } else {
    wm.hide(props.config.wmId);
  }
});
</script>

<style lang="postcss" module>
.layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.row {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 0.6vh;
  /* right of the scroll bar */
  padding-left: 4.6vh;
}

.leftOf {
  padding-left: 0;
  padding-right: 4.6vh;
  transform: translateX(-100%);
}

.frame {
  position: absolute;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  border: 3px solid theme("colors.gray.500");
  border-radius: 2px;
}

/* The items can be others by now */
.old {
  opacity: 0.3;
}

.ritual {
  position: absolute;
  color: theme("colors.gray.200");
  outline: 3px solid currentColor;
  animation: appear 0.25s ease-out;
}

.checking {
  color: theme("colors.blue.300");
}

.found {
  color: theme("colors.green.400");
}

.nothing {
  color: theme("colors.orange.400");
}

/* Right of the window of the game, which is a bit wider than the grid */
.status {
  position: absolute;
  top: 0;
  left: calc(100% + 4.6vh);
  width: max-content;
  max-width: 28vh;
  padding: 1vh 1.6vh;
  background: rgba(0, 0, 0, 0.9);
  border: 2px solid currentColor;
  border-radius: 4px;
  font-size: 2.4vh;
  font-weight: bold;
  line-height: 1.3;
}

.new_page {
  color: theme("colors.blue.300");
}

@keyframes appear {
  from {
    opacity: 0;
    transform: scale(1.04);
  }
}

.price {
  background: rgba(0, 0, 0, 0.85);
  border: 1px solid theme("colors.gray.600");
  border-radius: 2px;
  color: theme("colors.gray.200");
  line-height: 1.2;
  white-space: nowrap;

  .row > & {
    padding: 0.4vh 0.8vh;
    font-size: 1.8vh;
  }

  .frame > & {
    padding: 0 0.2vh;
    border: none;
    font-size: 1.2vh;
    line-height: 1.1;
    text-align: center;
    white-space: normal;
  }
}

.rune {
  text-transform: capitalize;
}

.great {
  border-color: theme("colors.teal.400");
  color: theme("colors.teal.400");
}

.good {
  border-color: theme("colors.green.500");
  color: theme("colors.green.500");
}

.bad {
  border-color: theme("colors.red.500");
  color: theme("colors.red.500");
}

.price.taken_rune {
  opacity: 0.6;
  text-decoration: line-through;
}

.taken {
  position: absolute;
  top: 9vh;
  left: 3vh;
  padding: 0.4vh 0.8vh;
  font-size: 1.6vh;
  text-transform: capitalize;
}

.neutral,
.count {
  color: theme("colors.gray.500");
}

.note {
  position: absolute;
  top: 1.5rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 1vh 2vh;
  color: theme("colors.gray.100");
  font-size: 2vh;
}
</style>
