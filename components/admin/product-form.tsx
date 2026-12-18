"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  createProductAction,
  updateProductAction,
} from "@/app/admin/products/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_DESCRIPTION_MIN,
  PRODUCT_FLAVOR_TAG_MAX_LENGTH,
  PRODUCT_FLAVOR_TAGS_MAX,
  PRODUCT_IMAGE_URL_MAX,
  PRODUCT_NAME_MAX,
  PRODUCT_NAME_MIN,
  PRODUCT_ORIGIN_MAX,
  PRODUCT_ORIGIN_MIN,
  PRODUCT_PRICE_MAX_CENTS,
  PRODUCT_SLUG_MAX,
  PRODUCT_SLUG_MIN,
  PRODUCT_STOCK_MAX,
  PRODUCT_WEIGHT_MAX,
  PRODUCT_WEIGHT_MIN,
  type ProductFormFieldErrors,
  type ProductFormState,
  type ProductFormValues,
} from "@/lib/admin-product-form";
import {
  PROCESS_LABELS,
  PROCESS_METHODS,
  ROAST_LABELS,
  ROAST_LEVELS,
} from "@/lib/constants";

const initialState: ProductFormState = { status: "idle" };

const selectClassName =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-8 sm:text-sm";

function FieldError({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function ProductForm({
  mode,
  initialValues,
  productId,
  imageOptions,
}: {
  mode: "create" | "edit";
  initialValues: ProductFormValues;
  productId?: string;
  imageOptions: string[];
}) {
  const action = mode === "create" ? createProductAction : updateProductAction;
  const [state, formAction, isPending] = useActionState(action, initialState);

  const values = state.status === "error" ? state.values : initialValues;
  const errors: ProductFormFieldErrors =
    state.status === "error" && state.fieldErrors ? state.fieldErrors : {};
  const formError = state.status === "error" ? state.formError : undefined;
  const maxPriceYuan = (
    Math.floor(PRODUCT_PRICE_MAX_CENTS / 100)
  ).toFixed(0);

  function fieldProps(field: keyof ProductFormFieldErrors) {
    const error = errors[field];
    return {
      "aria-invalid": Boolean(error),
      "aria-describedby": error ? `product-${field}-error` : undefined,
    };
  }

  return (
    <form
      action={formAction}
      noValidate
      aria-label="商品表单"
      className="mt-6 space-y-6"
    >
      {mode === "edit" && productId ? (
        <input type="hidden" name="id" value={productId} />
      ) : null}

      {formError ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </p>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="product-name">商品名称</Label>
          <Input
            id="product-name"
            name="name"
            type="text"
            maxLength={PRODUCT_NAME_MAX}
            placeholder={`${PRODUCT_NAME_MIN}~${PRODUCT_NAME_MAX} 个字符`}
            defaultValue={values.name}
            {...fieldProps("name")}
          />
          <FieldError
            id="product-name-error"
            message={errors.name}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-slug">slug</Label>
          <Input
            id="product-slug"
            name="slug"
            type="text"
            maxLength={PRODUCT_SLUG_MAX}
            placeholder="例如 ethiopia-yirgacheffe-washed"
            defaultValue={values.slug}
            spellCheck={false}
            autoCapitalize="none"
            {...fieldProps("slug")}
          />
          <p className="text-xs text-muted-foreground">
            {PRODUCT_SLUG_MIN}~{PRODUCT_SLUG_MAX} 位，仅小写字母、数字与连字符，用于商品详情 URL。
          </p>
          <FieldError id="product-slug-error" message={errors.slug} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-origin">产区</Label>
          <Input
            id="product-origin"
            name="origin"
            type="text"
            maxLength={PRODUCT_ORIGIN_MAX}
            placeholder={`${PRODUCT_ORIGIN_MIN}~${PRODUCT_ORIGIN_MAX} 个字符`}
            defaultValue={values.origin}
            {...fieldProps("origin")}
          />
          <FieldError id="product-origin-error" message={errors.origin} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-process">处理法</Label>
          <select
            id="product-process"
            name="process"
            defaultValue={values.process}
            className={selectClassName}
            {...fieldProps("process")}
          >
            {PROCESS_METHODS.map((method) => (
              <option key={method} value={method}>
                {PROCESS_LABELS[method]}
              </option>
            ))}
          </select>
          <FieldError id="product-process-error" message={errors.process} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-roast">烘焙度</Label>
          <select
            id="product-roast"
            name="roast"
            defaultValue={values.roast}
            className={selectClassName}
            {...fieldProps("roast")}
          >
            {ROAST_LEVELS.map((roast) => (
              <option key={roast} value={roast}>
                {ROAST_LABELS[roast]}
              </option>
            ))}
          </select>
          <FieldError id="product-roast-error" message={errors.roast} />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="product-flavor-tags">风味标签</Label>
          <Input
            id="product-flavor-tags"
            name="flavorTags"
            type="text"
            placeholder="用逗号分隔，如：茉莉花, 柑橘, 红茶"
            defaultValue={values.flavorTags}
            {...fieldProps("flavorTags")}
          />
          <p className="text-xs text-muted-foreground">
            最多 {PRODUCT_FLAVOR_TAGS_MAX} 个，单个最多{" "}
            {PRODUCT_FLAVOR_TAG_MAX_LENGTH} 个字符。
          </p>
          <FieldError
            id="product-flavorTags-error"
            message={errors.flavorTags}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-weight-grams">规格（克）</Label>
          <Input
            id="product-weight-grams"
            name="weightGrams"
            type="text"
            inputMode="numeric"
            placeholder={`${PRODUCT_WEIGHT_MIN}~${PRODUCT_WEIGHT_MAX}`}
            defaultValue={values.weightGrams}
            {...fieldProps("weightGrams")}
          />
          <FieldError
            id="product-weightGrams-error"
            message={errors.weightGrams}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-price-yuan">价格（元）</Label>
          <Input
            id="product-price-yuan"
            name="priceYuan"
            type="text"
            inputMode="decimal"
            placeholder={`大于 0，最多两位小数，最高 ${maxPriceYuan} 元`}
            defaultValue={values.priceYuan}
            {...fieldProps("priceYuan")}
          />
          <FieldError id="product-priceYuan-error" message={errors.priceYuan} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-stock">库存</Label>
          <Input
            id="product-stock"
            name="stock"
            type="text"
            inputMode="numeric"
            placeholder={`0~${PRODUCT_STOCK_MAX} 的整数`}
            defaultValue={values.stock}
            {...fieldProps("stock")}
          />
          <FieldError id="product-stock-error" message={errors.stock} />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="product-image-url">主图地址</Label>
          <Input
            id="product-image-url"
            name="imageUrl"
            type="text"
            list="product-image-options"
            maxLength={PRODUCT_IMAGE_URL_MAX}
            placeholder="选择内置素材，或粘贴 https:// 图片地址"
            defaultValue={values.imageUrl}
            {...fieldProps("imageUrl")}
          />
          <datalist id="product-image-options">
            {imageOptions.map((url) => (
              <option key={url} value={url} />
            ))}
          </datalist>
          <p className="text-xs text-muted-foreground">
            可从 {imageOptions.length} 张内置商品图中选择，或填写以 https:// 开头的图片 URL。
          </p>
          <FieldError id="product-imageUrl-error" message={errors.imageUrl} />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="product-description">商品简介</Label>
          <Textarea
            id="product-description"
            name="description"
            rows={5}
            maxLength={PRODUCT_DESCRIPTION_MAX}
            placeholder={`${PRODUCT_DESCRIPTION_MIN}~${PRODUCT_DESCRIPTION_MAX} 个字符的产地与风味描述`}
            defaultValue={values.description}
            {...fieldProps("description")}
          />
          <FieldError
            id="product-description-error"
            message={errors.description}
          />
        </div>

        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:gap-8">
          <label className="inline-flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={values.isActive}
              className="size-4 accent-primary"
            />
            上架（顾客端可见）
          </label>
          <label className="inline-flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
            <input
              type="checkbox"
              name="isFeatured"
              defaultChecked={values.isFeatured}
              className="size-4 accent-primary"
            />
            设为精选（首页展示）
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" className="h-11 sm:h-9" disabled={isPending}>
          {isPending
            ? "保存中…"
            : mode === "create"
              ? "创建商品"
              : "保存修改"}
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 sm:h-9">
          <Link href="/admin/products">取消</Link>
        </Button>
      </div>
    </form>
  );
}
