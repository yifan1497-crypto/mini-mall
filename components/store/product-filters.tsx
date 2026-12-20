"use client";

import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClearFiltersLink } from "@/components/store/clear-filters-link";
import { Input } from "@/components/ui/input";
import { ROAST_LABELS, ROAST_LEVELS } from "@/lib/constants";
import {
  KEYWORD_MAX_LENGTH,
  PRICE_RANGE_LABELS,
  PRICE_RANGES,
  type ProductFilters,
} from "@/lib/filters";

const checkboxClassName = "size-5 shrink-0 accent-primary md:size-4";
const optionLabelClassName =
  "inline-flex min-h-11 items-center gap-2 text-sm md:min-h-0";

export function ProductFiltersForm({
  filters,
  originOptions,
}: {
  filters: ProductFilters;
  originOptions: readonly string[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-8 rounded-xl border border-border/70 bg-card/50">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="product-filters-panel"
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium text-foreground md:hidden"
      >
        <span className="flex items-center gap-2">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          筛选与搜索
        </span>
        <ChevronDown
          className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      <div
        id="product-filters-panel"
        className={`${open ? "block" : "hidden"} p-4 sm:p-5 md:block`}
      >
        <form
          method="get"
          action="/products"
          aria-label="筛选条件"
          className="flex flex-col gap-5"
        >
        <div className="flex flex-col gap-2">
          <label htmlFor="product-search" className="text-sm font-medium">
            搜索
          </label>
          <Input
            id="product-search"
            type="search"
            name="q"
            defaultValue={filters.q}
            maxLength={KEYWORD_MAX_LENGTH}
            placeholder="搜索名称、产区或风味，如：耶加雪菲 / 云南 / 黑巧克力"
            className="bg-background sm:max-w-md"
          />
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <fieldset className="min-w-0">
            <legend className="text-sm font-medium">烘焙度</legend>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              {ROAST_LEVELS.map((roast) => (
                <label
                  key={roast}
                  className={optionLabelClassName}
                >
                  <input
                    type="checkbox"
                    name="roast"
                    value={roast}
                    defaultChecked={filters.roasts.includes(roast)}
                    className={checkboxClassName}
                  />
                  {ROAST_LABELS[roast]}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="min-w-0">
            <legend className="text-sm font-medium">产区</legend>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              {originOptions.map((origin) => (
                <label
                  key={origin}
                  className={optionLabelClassName}
                >
                  <input
                    type="checkbox"
                    name="origin"
                    value={origin}
                    defaultChecked={filters.origins.includes(origin)}
                    className={checkboxClassName}
                  />
                  {origin}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="min-w-0">
            <legend className="text-sm font-medium">价格</legend>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              <label className={optionLabelClassName}>
                <input
                  type="radio"
                  name="price"
                  value=""
                  defaultChecked={filters.price === null}
                  className={checkboxClassName}
                />
                不限
              </label>
              {PRICE_RANGES.map((range) => (
                <label
                  key={range}
                  className={optionLabelClassName}
                >
                  <input
                    type="radio"
                    name="price"
                    value={range}
                    defaultChecked={filters.price === range}
                    className={checkboxClassName}
                  />
                  {PRICE_RANGE_LABELS[range]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" className="h-11 sm:h-8">
              应用筛选
            </Button>
            <Button asChild variant="outline" className="h-11 sm:h-8">
              <ClearFiltersLink>清除全部筛选</ClearFiltersLink>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
