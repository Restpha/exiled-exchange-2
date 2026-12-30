<template>
  <div :class="$style.layer">
    <template v-if="shown">
      <div
        v-for="(mark, i) in shown.marks"
        :key="i"
        :class="shown.type === 'ritual' ? $style.frame : $style.row"
        :style="{
          left: `${mark.left}px`,
          top: `${mark.top}px`,
          width: shown.type === 'ritual' ? `${mark.width}px` : undefined,
          height: `${mark.height}px`,
          borderColor: mark.color ?? undefined,
        }"
      >
        <span
          :class="$style.price"
          :style="{
            borderColor: mark.color ?? undefined,
            color: mark.color ?? undefined,
          }"
          ><i v-if="mark.isBest" class="fas fa-star mr-1"></i>{{ mark.text
          }}<i v-if="mark.isUnsure" class="fas fa-exclamation-triangle ml-1"></i
        ></span>
      </div>
    </template>
    <div
      v-if="bestElsewhere"
      :class="$style.note"
      :style="{ color: bestElsewhere.color ?? undefined }"
      class="widget-default-style"
    >
      <i class="fas fa-star mr-1"></i>{{ bestElsewhere.text }}
    </div>
    <div v-else-if="note" :class="$style.note" class="widget-default-style">
      {{ note }}
    </div>
  </div>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";
import { defaultTiers, type ScreenPricesWidget } from "./widget";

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
      };
    },
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { inject, nextTick, toRef, watch } from "vue";
import type { WidgetManager } from "@/web/overlay/interfaces";
import { useScreenPrices } from "./use-screen-prices";

const props = defineProps<{
  config: ScreenPricesWidget;
}>();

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
  /* right of the scroll bar */
  padding-left: 4.6vh;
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

.note {
  position: absolute;
  top: 1.5rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.5rem 1rem;
  color: theme("colors.gray.100");
}
</style>
