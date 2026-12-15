import { Button } from "@/components/ui/button";
import { ClearFiltersLink } from "@/components/store/clear-filters-link";
import { Input } from "@/components/ui/input";
import { ORIGINS, ROAST_LABELS, ROAST_LEVELS } from "@/lib/constants";
import {
  KEYWORD_MAX_LENGTH,
  PRICE_RANGE_LABELS,
  PRICE_RANGES,
  type ProductFilters,
} from "@/lib/filters";

const checkboxClassName = "size-4 shrink-0 accent-primary";

export function ProductFiltersForm({
  filters,
}: {
  filters: ProductFilters;
}) {
  return (
    <form
      method="get"
      action="/products"
      aria-label="筛选条件"
      className="mt-8 rounded-xl border border-border/70 bg-card/50 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-5">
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
                  className="inline-flex items-center gap-2 text-sm"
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
              {ORIGINS.map((origin) => (
                <label
                  key={origin}
                  className="inline-flex items-center gap-2 text-sm"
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
              <label className="inline-flex items-center gap-2 text-sm">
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
                  className="inline-flex items-center gap-2 text-sm"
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
          <Button type="submit">应用筛选</Button>
          <Button asChild variant="outline">
            <ClearFiltersLink>清除全部筛选</ClearFiltersLink>
          </Button>
        </div>
      </div>
    </form>
  );
}
