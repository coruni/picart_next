/**
 * 公开配置（`GET /config/public`）结构处理。
 *
 * 后端返回的是**按业务域分组的两层嵌套**结构（见 `DtoPublicConfigsDto`）：
 * ```
 * {
 *   site: { site_name: "PicArt", site_contact: "..." },
 *   advertisement: { advertisement_enabled: false },
 *   oauth: { ... },
 *   search: { search_enabled: true },
 *   upload: { ... },
 * }
 * ```
 * 但前端各消费方一律按扁平 key 读取（`config.site_name`）。两者直接对接会
 * 永远取不到值，因此统一在这里展平。
 */

/**
 * 把分组嵌套的公开配置展平成 `{ site_name: ..., ... }`。
 *
 * 出于兼容性考虑，顶层已经扁平的值也会被保留（后出现的分组值覆盖同名顶层值）。
 */
export function flattenPublicConfig(
  values: unknown,
): Record<string, unknown> | null {
  if (!values || typeof values !== "object") return null;

  const flat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values as Record<string, unknown>)) {
    const isGroup = value !== null && typeof value === "object" && !Array.isArray(value);
    if (isGroup) {
      Object.assign(flat, value as Record<string, unknown>);
    } else {
      flat[key] = value;
    }
  }
  return flat;
}
