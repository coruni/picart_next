// 后端这次导出的 openapi.json 漏了一批入参（21 个 requestBody、34 个接口的 query）
// 和几个响应字段（文章合集、用户认证、分类父级、合集作者）。
// 缺失的原始定义存在 scripts/openapi-legacy-inputs.json，每次生成前补回去。
// 后端补齐后删掉这个脚本和数据文件即可，缺口清单见 docs/api-compat.md。
import { readFileSync, writeFileSync } from "node:fs";

const SRC = "openapi.json";
const PATCH = "scripts/openapi-legacy-inputs.json";
const OUT = ".openapi.patched.json";

const spec = JSON.parse(readFileSync(SRC, "utf8"));
const patch = JSON.parse(readFileSync(PATCH, "utf8"));

let bodies = 0;
let params = 0;
let fields = 0;
const missed = [];

const { schemaProperties, bodyProperties, ...operations } = patch;
for (const [name, props] of Object.entries(schemaProperties ?? {})) {
  const schema = spec.components?.schemas?.[name];
  if (!schema) {
    missed.push(name);
    continue;
  }
  schema.properties = schema.properties ?? {};
  for (const [key, value] of Object.entries(props)) {
    if (schema.properties[key]) continue;
    schema.properties[key] = value;
    fields += 1;
  }
}

// /upload/file 这次导出的 inline body 漏了秒传 metadata，scene 枚举也少了 other
let bodyFields = 0;
for (const [key, fix] of Object.entries(bodyProperties ?? {})) {
  const [method, path] = [key.split(" ")[0].toLowerCase(), key.slice(key.indexOf(" ") + 1)];
  const schema = spec.paths?.[path]?.[method]?.requestBody?.content?.["multipart/form-data"]?.schema;
  if (!schema) {
    missed.push(key);
    continue;
  }
  schema.properties = schema.properties ?? {};
  for (const [name, value] of Object.entries(fix.properties ?? {})) {
    if (schema.properties[name]) continue;
    schema.properties[name] = value;
    bodyFields += 1;
  }
  for (const [name, values] of Object.entries(fix.enumValues ?? {})) {
    const prop = schema.properties[name];
    if (!prop?.enum) continue;
    for (const value of values) {
      if (prop.enum.includes(value)) continue;
      prop.enum.push(value);
      bodyFields += 1;
    }
  }
}

for (const [key, fix] of Object.entries(operations)) {
  const [method, path] = [key.split(" ")[0].toLowerCase(), key.slice(key.indexOf(" ") + 1)];
  const op = spec.paths?.[path]?.[method];
  if (!op) {
    missed.push(key);
    continue;
  }
  if (fix.requestBody && !op.requestBody) {
    op.requestBody = fix.requestBody;
    bodies += 1;
  }
  if (fix.parameters) {
    const have = new Set((op.parameters ?? []).map((p) => `${p.in}:${p.name}`));
    for (const p of fix.parameters) {
      if (have.has(`${p.in}:${p.name}`)) continue;
      op.parameters = op.parameters ?? [];
      op.parameters.push(p);
      params += 1;
    }
  }
}

// /banners/active 的 example 是 list，schema 却写成单个 BannerDto，生成端会当成对象
const activeBanners = spec.paths?.["/banners/active"]?.get?.responses?.["200"]?.content?.["application/json"]?.schema?.allOf?.[1]?.properties?.data;
if (activeBanners?.$ref === "#/components/schemas/dto.BannerDto") {
  activeBanners.$ref = undefined;
  activeBanners.type = "array";
  activeBanners.items = { $ref: "#/components/schemas/dto.BannerDto" };
}

// did 这类设备头由客户端初始化时统一注入，单接口不该标成必填
let optionalHeaders = 0;
for (const item of Object.values(spec.paths ?? {})) {
  for (const op of Object.values(item)) {
    if (!op || typeof op !== "object") continue;
    for (const h of op.parameters ?? []) {
      if (h.in === "header" && ["did", "device-id", "device-id2"].includes(h.name.toLowerCase()) && h.required) {
        h.required = false;
        optionalHeaders += 1;
      }
    }
  }
}

// 新 spec 里同一份分页参数有的标 string 有的标 number，调用点统一传 number
let normalizedPage = 0;
for (const item of Object.values(spec.paths ?? {})) {
  for (const op of Object.values(item)) {
    if (!op || typeof op !== "object") continue;
    for (const p of op.parameters ?? []) {
      if (p.in === "query" && ["page", "limit"].includes(p.name) && p.schema?.type === "string") {
        p.schema.type = "number";
        normalizedPage += 1;
      }
    }
  }
}

writeFileSync(OUT, JSON.stringify(spec, null, 2));
console.log(`补回 requestBody ${bodies} 处、query 参数 ${params} 个、响应字段 ${fields} 个、上传 body 字段 ${bodyFields} 个、分页类型 ${normalizedPage} 处、设备头 ${optionalHeaders} 处 -> ${OUT}`);
if (missed.length) console.warn(`这些接口在新 spec 里已经不存在，跳过：${missed.join(", ")}`);
