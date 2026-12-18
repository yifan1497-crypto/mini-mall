/**
 * 外部图片地址判断。
 * 后台允许管理员填写 https 图片 URL；此类地址直接交由浏览器加载（unoptimized），
 * 不加入 next.config 远程域名白名单，也避免图片优化器抓取任意外部地址。
 */
export function isRemoteImageUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
