import type { CategoryOption } from "@/components/ui/CategorySelect";
import type { CategoryList } from "@/types";

export type CategoryOptionsBundle = {
  parents: CategoryOption[];
  childrenByParentId: Map<string, CategoryOption[]>;
};

/**
 * 把接口返回的分类树摊平成 CategorySelect 需要的父级选项 + 子级映射
 */
export function buildCategoryOptions(
  categories: CategoryList,
): CategoryOptionsBundle {
  const parents: CategoryOption[] = [];
  const childrenByParentId = new Map<string, CategoryOption[]>();

  for (const category of categories) {
    if (!category.parent_id || category.parent_id === "0") {
      parents.push({
        value: String(category.id),
        label: (category.name ?? ""),
        ...(category.avatar?.origin ? { avatar: category.avatar.origin } : {}),
      });
    }

    if (category.children && category.children.length > 0) {
      childrenByParentId.set(
        String(category.id ?? ""),
        category.children.map((child) => ({
          value: String(child.id),
          label: child.name ?? "",
          ...(child.avatar?.origin ? { avatar: child.avatar.origin } : {}),
        })),
      );
    }
  }

  return { parents, childrenByParentId };
}
