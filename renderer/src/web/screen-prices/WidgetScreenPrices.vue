<template>
  <div :class="$style.layer">
    <template v-if="shown">
      <div
        v-for="(mark, i) in shown.marks"
        :key="i"
        :class="[
          shown.type === 'ritual' ? $style.frame : $style.row,
          mark.isLeftOf && $style.leftOf,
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
import { inject, nextTick, toRef, watch } from "vue";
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
  padding: 0.5rem 1rem;
  color: theme("colors.gray.100");
}
</style>
