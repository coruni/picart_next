"use client";

import {
  articleControllerCreate,
  articleControllerFindOne,
  articleControllerUpdate,
  categoryControllerFindAll,
  categoryControllerFindOne,
  CreateArticleDto,
  type DtoCreateArticleRequest,
  type DtoUpdateArticleRequest,
  uploadControllerUploadFile,
} from "@/api";
import { getImageUrl } from "@/types/image";
import DownloadDialog from "@/components/article/DownloadDialog";
import { Editor } from "@/components/editor";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { useCategories } from "@/components/providers/CategoriesProvider";
import { useUploadConfig } from "@/components/providers/UploadConfigProvider";
import { Button } from "@/components/ui/Button";
import { CategoryOption, CategorySelect } from "@/components/ui/CategorySelect";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Form, FormField } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { TagSelect } from "@/components/ui/TagSelect";
import { useForm } from "@/hooks/useForm";
import { useRouter } from "@/i18n/routing";
import {
  cn,
  getErrorMessage,
  hasMeaningfulRichTextContent,
  prepareRichTextHtmlForDisplay,
  sanitizeRichTextHtml,
  showToast,
} from "@/lib";
import { buildCategoryOptions } from "@/lib/category-options";
import { getCropExportType } from "@/lib/imageProcessing";
import { useUserStore } from "@/stores";
import type { CategoryList } from "@/types";
import { Edit, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import type Quill from "quill";
import { useEffect, useMemo, useRef, useState } from "react";
import AvatarEditor from "react-avatar-editor";

type CreatePostFormData = {
  cover: string;
  title: string;
  content: string;
  category_id: string;
  tagIds: string[];
  tagNames: string[];
  requireFollow?: boolean;
  requirePayment?: boolean;
  requireMembership?: boolean;
  listRequireLogin?: boolean;
  requireLogin?: boolean;
  viewPrice?: number;
  downloads?: CreateArticleDto["downloads"];
  sort?: number;
  type: "mixed" | "image";
  allowReprint?: boolean;
};

type CreatePostPageProps = {
  params: Promise<{
    locale: string;
    articleId: string;
  }>;
};

export default function CreatePostPage(_props: CreatePostPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const articleId = searchParams.get("articleId");
  const isEditMode = !!articleId;
  const [showDownloadDialog, setShowDownloadDialog] = useState(false);

  const t = useTranslations("createPost");
  const tc = useTranslations("common");
  const tTag = useTranslations("tagSelect");
  const { config: uploadConfig } = useUploadConfig();
  const sharedCategories = useCategories();
  const coverEditorRef = useRef<AvatarEditor>(null);
  const currentUser = useUserStore((state) => state.user);
  const canRequirePayment = currentUser?.is_member === true;
  const editorRef = useRef<Quill | null>(null);
  const latestContentRef = useRef("");

  const getLatestEditorContent = (value?: string) => {
    const editorHtml = sanitizeRichTextHtml(
      editorRef.current?.root.innerHTML || "",
    );
    return (
      editorHtml ||
      sanitizeRichTextHtml(latestContentRef.current || value || "")
    );
  };

  const [articleLoading, setArticleLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [showCoverEditor, setShowCoverEditor] = useState(false);
  const [selectedCoverImage, setSelectedCoverImage] = useState<File | null>(
    null,
  );
  const [coverScale, setCoverScale] = useState(1);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverDragActive, setCoverDragActive] = useState(false);

  const [parentCategories, setParentCategories] = useState<CategoryOption[]>(
    [],
  );
  const [childCategories, setChildCategories] = useState<CategoryOption[]>([]);
  const [selectedParentId, setSelectedParentId] = useState<string>("");
  const [initialTagOptions, setInitialTagOptions] = useState<
    { value: string; label: string }[]
  >([]);
  const [showChildSelect, setShowChildSelect] = useState(false);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [_parentSearching, setParentSearching] = useState(false);
  const [_childSearching, setChildSearching] = useState(false);

  const initialParentCategoriesRef = useRef<CategoryOption[]>([]);
  const childrenMapRef = useRef<Map<string, CategoryOption[]>>(new Map());
  const parentSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const childSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const childSearchSeqRef = useRef(0);
  const parentSearchSeqRef = useRef(0);
  const lastParentQueryRef = useRef<string | null>(null);
  const lastChildQueryRef = useRef<string | null>(null);
  const parentSearchAbortControllerRef = useRef<AbortController | null>(null);
  const childSearchAbortControllerRef = useRef<AbortController | null>(null);
  const hasFetchedArticleRef = useRef(false);

  const {
    values,
    errors,
    touched,
    handleChange,
    handleBlur,
    isSubmitting,
    handleSubmit,
    setFieldValues,
  } = useForm<CreatePostFormData>({
    initialValues: {
      cover: "",
      title: "",
      content: "",
      category_id: "",
      tagIds: [],
      tagNames: [],
      requireLogin: false,
      requireFollow: false,
      requirePayment: false,
      requireMembership: false,
      listRequireLogin: false,
      viewPrice: 0,
      sort: 0,
      type: "mixed",
      allowReprint: false,
    },
    validationRules: {
      title: {
        required: t("form.titleRequired"),
        minLength: { value: 4, message: t("form.titleMinLength") },
        maxLength: { value: 200, message: t("form.titleMaxLength") },
      },
      content: {
        validate: (value) =>
          hasMeaningfulRichTextContent(getLatestEditorContent(value))
            ? true
            : t("form.contentRequired"),
      },
      category_id: { required: t("form.categoryRequired") },
    },

    async onSubmit(values) {
      const sanitizedContent = getLatestEditorContent(values.content);
      const body = {
        title: values.title,
        cover: values.cover,
        content: sanitizedContent,
        category_id: values.category_id,
        sort: 0,
        type: "mixed",
        tag_ids: values.tagIds,
        tag_names: values.tagNames,
        require_login: values.requireLogin,
        require_follow: values.requireFollow,
        require_payment: values.requirePayment,
        require_membership: values.requireMembership,
        list_require_login: values.listRequireLogin,
        allow_reprint: values.allowReprint,
        view_price: values.viewPrice,
        downloads: values.downloads?.map((download) => ({
          type: download.type === "telegram" ? "other" : download.type,
          url: download.url,
          password: download.password,
          extraction_code: download.extractionCode,
          visible_without_permission: download.visibleWithoutPermission,
        })),
      } satisfies DtoCreateArticleRequest & DtoUpdateArticleRequest;

      let newArticleId: string | undefined;

      try {
        if (isEditMode && articleId) {
          const response = await articleControllerUpdate({
            path: { id: articleId },
            body,
          });
          newArticleId = String(response?.data?.data?.id ?? articleId);
        } else {
          const response = await articleControllerCreate({ body });
          newArticleId = (response as { data?: { data?: { id?: string } } })
            ?.data?.data?.id;
        }
      } catch (error) {
        console.error("提交文章失败:", error);
        showToast(getErrorMessage(error, "提交失败"));
        throw error;
      }

      try {
        if (newArticleId) {
          await router.push(`/article/${newArticleId}`);
        } else {
          await router.push("/");
        }
      } catch {
        try {
          router.back();
        } catch {
          window.location.href = "/";
        }
      }
    },
  });

  const handleDownloadSubmit = (data: CreatePostFormData["downloads"]) => {
    setFieldValues({
      downloads: data,
    });
    setShowDownloadDialog(false);
  };

  useEffect(() => {
    if (!canRequirePayment && values.requirePayment) {
      setFieldValues({ requirePayment: false, viewPrice: 0 });
    }
  }, [canRequirePayment, values.requirePayment, setFieldValues]);

  const previewHtml = useMemo(
    () => prepareRichTextHtmlForDisplay(values.content || ""),
    [values.content],
  );

  const selectedParentCategory = useMemo(
    () => parentCategories.find((item) => item.value === selectedParentId),
    [parentCategories, selectedParentId],
  );

  const selectedChildCategory = useMemo(
    () => childCategories.find((item) => item.value === values.category_id),
    [childCategories, values.category_id],
  );

  useEffect(() => {
    if (!isEditMode || !articleId) return;
    if (hasFetchedArticleRef.current) return;
    hasFetchedArticleRef.current = true;

    const fetchArticle = async () => {
      setArticleLoading(true);
      try {
        const response = await articleControllerFindOne({
          path: { id: articleId },
        });
        const article = response.data?.data;
        if (article) {
          setFieldValues({
            cover: getImageUrl(article.cover, "original"),
            title: article.title || "",
            content: (latestContentRef.current = sanitizeRichTextHtml(
              article.content || "",
            )),
            category_id: String(article.category?.id || ""),
            tagIds: article.tags?.map((tag) => String(tag.id)) || [],
            tagNames: [],
            requireLogin: article.require_login || false,
            requireFollow: article.require_follow || false,
            requirePayment: article.require_payment || false,
            requireMembership: article.require_membership || false,
            listRequireLogin: article.list_require_login || false,
            downloads: article.downloads?.map((download) => ({
              type: download.type,
              url: download.url,
              password: download.password,
              extractionCode: download.extraction_code,
              visibleWithoutPermission: download.visible_without_permission,
            })) || [],
            viewPrice: Number(article.view_price) || 0,
            sort: article.sort || 0,
            type: (article.type as "mixed" | "image") || "mixed",
          });
          setInitialTagOptions(
            article.tags?.map((tag) => ({
              value: String(tag.id),
              label: tag.name || "",
            })) || [],
          );

          const categoryId = article.category?.id;
          if (!categoryId) return;
          const category = (await categoryControllerFindOne({ path: { id: categoryId } })).data?.data;
          if (!category) return;
          const parentId = category.parent_id;
          const parent = sharedCategories.find((item) => item.id === category.parent_id);
          const categoryIdStr = String(category.id);

          if (parentId) {
            const parentOption: CategoryOption = {
              value: String(parentId),
              label: parent?.name || "",
              ...(parent?.avatar
                ? { avatar: parent.avatar }
                : {}),
            };

            setParentCategories((prev) => {
              if (prev.some((p) => p.value === String(parentId)))
                return prev;
              const updated = [...prev, parentOption];
              initialParentCategoriesRef.current = updated;
              return updated;
            });

            const childOption: CategoryOption = {
              value: categoryIdStr,
              label: category.name || "",
              ...(category.avatar ? { avatar: category.avatar } : {}),
            };

            const existingChildren =
              childrenMapRef.current.get(parentId) || [];
            if (!existingChildren.some((c) => c.value === categoryIdStr)) {
              childrenMapRef.current.set(parentId, [
                ...existingChildren,
                childOption,
              ]);
            }

            setSelectedParentId(String(parentId));
            setChildCategories(childrenMapRef.current.get(parentId) || []);
            setShowChildSelect(true);
          } else {
            const parentOption: CategoryOption = {
              value: categoryIdStr,
              label: category.name || "",
              ...(category.avatar ? { avatar: category.avatar } : {}),
            };

            setParentCategories((prev) => {
              if (prev.some((p) => p.value === categoryIdStr)) return prev;
              const updated = [...prev, parentOption];
              initialParentCategoriesRef.current = updated;
              return updated;
            });
          }
        }
      } catch (error) {
        console.error("获取文章失败:", error);
      } finally {
        setArticleLoading(false);
      }
    };
    fetchArticle();
  }, [isEditMode, articleId, setFieldValues, sharedCategories]);

  useEffect(() => {
    // 分类树已由根布局 SSR 取过，缺失时（接口抖动）再兜底请求一次
    // 已初始化过（含用户刚建的分类）就不再覆盖
    if (initialParentCategoriesRef.current.length > 0) {
      setCategoriesLoading(false);
      return;
    }

    const applyOptions = (categories: CategoryList) => {
      const { parents, childrenByParentId } = buildCategoryOptions(categories);
      setParentCategories(parents);
      initialParentCategoriesRef.current = parents;
      childrenByParentId.forEach((children, parentId) => {
        childrenMapRef.current.set(parentId, children);
      });
      setCategoriesLoading(false);
    };

    if (sharedCategories.length > 0) {
      applyOptions(sharedCategories);
      return;
    }

    let cancelled = false;
    categoryControllerFindAll()
      .then((response) => {
        if (cancelled) return;
        applyOptions(response.data?.data?.list ?? []);
      })
      .catch((error) => {
        console.error("获取分类失败:", error);
        setCategoriesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sharedCategories]);

  useEffect(() => {
    return () => {
      parentSearchAbortControllerRef.current?.abort();
      childSearchAbortControllerRef.current?.abort();
      if (parentSearchTimerRef.current)
        clearTimeout(parentSearchTimerRef.current);
      if (childSearchTimerRef.current)
        clearTimeout(childSearchTimerRef.current);
    };
  }, []);

  const handleParentCategoryChange = (value: string) => {
    setSelectedParentId(value);
    const parentId = value;
    const children = childrenMapRef.current.get(parentId) || [];
    setChildCategories(children);
    setFieldValues({ category_id: "" });
    setShowChildSelect(children.length > 0);
    lastChildQueryRef.current = null;
  };

  const handleChildCategoryChange = (value: string) => {
    setFieldValues({ category_id: value });
  };

  const handleTagChange = (value: string[]) => {
    setFieldValues({ tagIds: value });
  };

  const handleTagNameChange = (value: string[]) => {
    setFieldValues({ tagNames: value });
  };

  const _handleSearchParentCategories = (query: string) => {
    if (query === lastParentQueryRef.current) return;
    lastParentQueryRef.current = query;

    if (parentSearchTimerRef.current)
      clearTimeout(parentSearchTimerRef.current);

    if (!query.trim()) {
      setParentCategories(initialParentCategoriesRef.current);
      return;
    }

    parentSearchTimerRef.current = setTimeout(async () => {
      const seq = ++parentSearchSeqRef.current;
      parentSearchAbortControllerRef.current?.abort();
      const abortController = new AbortController();
      parentSearchAbortControllerRef.current = abortController;
      setParentSearching(true);
      try {
        const response = await categoryControllerFindAll({
          query: { name: query },
          signal: abortController.signal,
        });
        if (
          seq !== parentSearchSeqRef.current ||
          parentSearchAbortControllerRef.current !== abortController
        )
          return;
        if (response.data?.data?.list) {
          const parents = response.data.data.list
            .filter((cat) => !cat.parent_id || cat.parent_id === "0")
            .map((cat) => ({
              value: String(cat.id),
              label: cat.name || "",
              ...(cat.avatar ? { avatar: cat.avatar } : {}),
            }));
          setParentCategories(parents);
        }
      } catch (error) {
        if (abortController.signal.aborted) return;
        console.error("搜索父分类失败:", error);
      } finally {
        if (
          seq === parentSearchSeqRef.current &&
          parentSearchAbortControllerRef.current === abortController
        ) {
          parentSearchAbortControllerRef.current = null;
          setParentSearching(false);
        }
      }
    }, 300);
  };

  const _handleSearchChildCategories = (query: string) => {
    if (!selectedParentId) return;
    if (query === lastChildQueryRef.current) return;
    lastChildQueryRef.current = query;

    if (childSearchTimerRef.current) clearTimeout(childSearchTimerRef.current);

    if (!query.trim()) {
      const parentId = selectedParentId;
      const cached = childrenMapRef.current.get(parentId) || [];
      const currentSelectedId = values.category_id;
      if (
        currentSelectedId &&
        !cached.find((c) => c.value === currentSelectedId)
      ) {
        const selectedChild = childCategories.find(
          (c) => c.value === currentSelectedId,
        );
        if (selectedChild) {
          setChildCategories([...cached, selectedChild]);
          return;
        }
      }
      setChildCategories(cached);
      return;
    }

    childSearchTimerRef.current = setTimeout(async () => {
      const seq = ++childSearchSeqRef.current;
      childSearchAbortControllerRef.current?.abort();
      const abortController = new AbortController();
      childSearchAbortControllerRef.current = abortController;
      setChildSearching(true);
      try {
        const parentId = selectedParentId;
        const currentSelectedId = values.category_id;
        const response = await categoryControllerFindAll({
          query: { name: query, parent_id: String(parentId) },
          signal: abortController.signal,
        });
        if (
          seq !== childSearchSeqRef.current ||
          childSearchAbortControllerRef.current !== abortController
        )
          return;
        if (response.data?.data?.list) {
          const results: CategoryOption[] = response.data.data.list
            .filter((cat) => cat.parent_id === String(parentId))
            .map((cat) => ({
              value: String(cat.id),
              label: cat.name || "",
              ...(cat.avatar ? { avatar: cat.avatar } : {}),
            }));

          if (
            currentSelectedId &&
            !results.find((c) => c.value === currentSelectedId)
          ) {
            const selectedChild = childCategories.find(
              (c) => c.value === currentSelectedId,
            );
            if (selectedChild) results.push(selectedChild);
          }

          setChildCategories(results);
        }
      } catch (error) {
        if (abortController.signal.aborted) return;
        console.error("搜索子分类失败:", error);
      } finally {
        if (
          seq === childSearchSeqRef.current &&
          childSearchAbortControllerRef.current === abortController
        ) {
          childSearchAbortControllerRef.current = null;
          setChildSearching(false);
        }
      }
    }, 300);
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedCoverImage(file);
    setShowCoverEditor(true);
    setCoverScale(1);
    e.target.value = "";
  };

  const handleCoverDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setCoverDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    setSelectedCoverImage(file);
    setShowCoverEditor(true);
    setCoverScale(1);
  };

  const handleCoverWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const newScale = Math.min(Math.max(coverScale - e.deltaY * 0.001, 1), 3);
    setCoverScale(newScale);
  };

  const handleSaveCover = async () => {
    if (!coverEditorRef.current || !selectedCoverImage) return;
    setCoverUploading(true);
    try {
      const canvas = coverEditorRef.current.getImageScaledToCanvas();
      const exportType = getCropExportType(
        selectedCoverImage,
        uploadConfig?.image_processing?.format ??
          uploadConfig?.compression?.image?.format,
      );
      const blob = await new Promise<Blob>((resolve) => {
        canvas.toBlob((blob) => {
          resolve(blob!);
        }, exportType);
      });
      const croppedFile = new File([blob], selectedCoverImage.name, {
        type: exportType,
      });
      const { data } = await uploadControllerUploadFile({
        body: { file: croppedFile },
      });
      if (data?.data?.[0]) {
        setFieldValues({ cover: data.data[0].url! });
        setShowCoverEditor(false);
        setSelectedCoverImage(null);
      }
    } catch (error) {
      console.error("封面上传失败:", error);
      showToast(getErrorMessage(error, "封面上传失败"));
    } finally {
      setCoverUploading(false);
    }
  };

  const handleCancelCoverEdit = () => {
    setShowCoverEditor(false);
    setSelectedCoverImage(null);
    setCoverScale(1);
  };

  return (
    <div className="page-container">
      <div className="flex-1 max-w-4xl mx-auto bg-card rounded-xl flex flex-col">
        <div className="px-6 h-14 flex items-center border-b border-border">
          <div className="h-full flex-1 flex items-center">
            <span className="font-bold text-base pr-6">
              {isEditMode ? t("editTitle") : t("title")}
            </span>
          </div>
        </div>
        <div className="flex-1">
          <div className="px-4 md:px-6 pb-6">
            {articleLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="size-8 animate-spin text-primary" />
                <span className="ml-2 text-primary">{t("loading")}</span>
              </div>
            ) : (
              <Form errors={errors} onSubmit={handleSubmit} touched={touched}>
                <FormField
                  name="cover"
                  label={values.cover ? "" : t("cover.upload")}
                  className={cn(!values.cover && "pt-4")}
                >
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverChange}
                    className="hidden"
                    id="cover-upload"
                  />
                  <div
                    className={cn(
                      "flex items-center gap-4",
                      values.cover && "-mx-6",
                    )}
                  >
                    {values.cover ? (
                      <div className="relative w-full aspect-21/9">
                        <ImageWithFallback
                          fill
                          src={values.cover}
                          alt={t("cover.preview")}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute right-6 bottom-4 flex items-center space-x-6">
                          <label
                            htmlFor="cover-upload"
                            className={cn(
                              "bg-black/65 text-white font-semibold group hover:bg-primary rounded-full",
                              "flex items-center justify-center p-2 cursor-pointer",
                              "outline-0 border-0 focus:outline-0",
                            )}
                          >
                            <Edit size={16} />
                          </label>
                          <button
                            className={cn(
                              "bg-black/65 text-white font-semibold group hover:bg-primary rounded-full",
                              "flex items-center justify-center p-2 cursor-pointer",
                              "outline-0 border-0 focus:outline-0",
                            )}
                            onClick={() => setFieldValues({ cover: "" })}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label
                        htmlFor="cover-upload"
                        onDragOver={(e) => {
                          e.preventDefault();
                          setCoverDragActive(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          setCoverDragActive(false);
                        }}
                        onDrop={handleCoverDrop}
                        className={cn(
                          "flex w-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors",
                          coverDragActive
                            ? "border-primary bg-primary/5"
                            : "border-border hover:border-primary hover:bg-muted",
                        )}
                      >
                        <ImagePlus
                          className={cn(
                            "size-8 transition-colors",
                            coverDragActive
                              ? "text-primary"
                              : "text-secondary",
                          )}
                        />
                        <p
                          className={cn(
                            "text-sm font-medium transition-colors",
                            coverDragActive
                              ? "text-primary"
                              : "text-secondary",
                          )}
                        >
                          {t("cover.dragHint")}
                        </p>
                      </label>
                    )}
                  </div>
                </FormField>
                <FormField name="title" label={t("form.title")}>
                  <Input
                    name="title"
                    maxLength={200}
                    onChange={handleChange("title")}
                    onBlur={handleBlur("title")}
                    value={values.title}
                    placeholder={t("form.titlePlaceholder")}
                    fullWidth
                    showMaxLength
                    className="block h-14"
                  />
                </FormField>
                <FormField name="content" label={t("form.content")}>
                  <Editor
                    ref={editorRef}
                    value={values.content}
                    onChange={(value: string) => {
                      const sanitized = sanitizeRichTextHtml(value || "");
                      latestContentRef.current = sanitized;
                      setFieldValues({ content: sanitized });
                    }}
                    placeholder={t("form.contentPlaceholder")}
                    className="min-h-75"
                  />
                </FormField>
                <FormField
                  name="categoryId"
                  label={t("form.publishTo")}
                  className="pt-4"
                >
                  <div className="flex items-stretch gap-2 min-w-0">
                    <CategorySelect
                      value={selectedParentId}
                      onChange={handleParentCategoryChange}
                      options={parentCategories}
                      placeholder={t("form.selectCategory")}
                      disabled={categoriesLoading}
                      className="flex-1 min-w-0"
                      inputClassName="min-h-12"
                    />
                    {selectedParentId && showChildSelect && (
                      <>
                        <span className="relative w-3 shrink-0 before:absolute mx-1 before:top-1/2 before:left-0 before:right-0 before:h-px before:bg-[#b2bdce]" />
                        <CategorySelect
                          value={values.category_id}
                          onChange={handleChildCategoryChange}
                          options={childCategories}
                          parentId={selectedParentId}
                          placeholder={t("form.selectSubCategory")}
                          className="flex-1 min-w-0"
                          inputClassName="min-h-12"
                        />
                      </>
                    )}
                  </div>
                </FormField>
                <FormField name="tagIds" label={tTag("label")} className="pt-4">
                  <TagSelect
                    value={values.tagIds}
                    onChange={handleTagChange}
                    customValue={values.tagNames}
                    onCustomChange={handleTagNameChange}
                    initialSelectedOptions={initialTagOptions}
                    placeholder={tTag("placeholder")}
                    disabled={false}
                    className="w-full"
                    inputClassName="min-h-12"
                  />
                </FormField>
                <div className="mv-3">
                  <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {t("settings.title")}
                  </label>
                  <div className="border border-border p-3 rounded-lg inline-block max-w-100 w-full space-y-3">
                    <div className="text-sm font-medium text-gray-400">
                      {t("settings.resourceTitle")}
                    </div>
                    <FormField name="ddownloads">
                      <div className="flex items-center justify-between">
                        <label className="text-black/65 dark:text-white text-sm">
                          {t("settings.downloads")}
                        </label>
                        <Button
                          onClick={() => setShowDownloadDialog(true)}
                          className="rounded-full w-11 h-6"
                        >
                          <Plus size={20} />
                        </Button>
                      </div>
                    </FormField>
                    <div className="text-sm font-medium text-gray-400">
                      {t("settings.permissionTitle")}
                    </div>
                    <div className="flex flex-col gap-2">
                      <FormField name="requireLogin">
                        <div className="flex items-center justify-between">
                          <label className="text-black/65 dark:text-white text-sm">
                            {t("settings.require_login")}
                          </label>
                          <Switch
                            checked={values.requireLogin}
                            onCheckedChange={(checked) =>
                              setFieldValues({ requireLogin: checked })
                            }
                          />
                        </div>
                      </FormField>
                      <FormField name="requireFollow">
                        <div className="flex items-center justify-between">
                          <label className="text-black/65 dark:text-white text-sm">
                            {t("settings.require_follow")}
                          </label>
                          <Switch
                            checked={values.requireFollow}
                            onCheckedChange={(checked) =>
                              setFieldValues({ requireFollow: checked })
                            }
                          />
                        </div>
                      </FormField>
                      <FormField name="allowReprint">
                        <div className="flex items-center justify-between">
                          <label className="text-black/65 dark:text-white text-sm">
                            {t("settings.allow_reprint")}
                          </label>
                          <Switch
                            checked={values.allowReprint}
                            onCheckedChange={(checked) =>
                              setFieldValues({ allowReprint: checked })
                            }
                          />
                        </div>
                      </FormField>
                      <FormField name="requireMembership">
                        <div className="flex items-center justify-between">
                          <label className="text-black/65 dark:text-white text-sm">
                            {t("settings.require_membership")}
                          </label>
                          <Switch
                            checked={values.requireMembership}
                            onCheckedChange={(checked) =>
                              setFieldValues({ requireMembership: checked })
                            }
                          />
                        </div>
                      </FormField>
                      {values.allowReprint && (
                        <div className="space-y-1 text-xs text-secondary p-2 border border-border rounded-lg col-span-2">
                          <p>
                            <span className="font-medium">
                              {t("settings.allow_reprintEnabledTitle")}
                            </span>{" "}
                            {t("settings.allow_reprintEnabledDescription")}
                          </p>
                          <p>
                            <span className="font-medium">
                              {t("settings.allow_reprintDisabledTitle")}
                            </span>{" "}
                            {t("settings.allow_reprintDisabledDescription")}
                          </p>
                        </div>
                      )}
                      {canRequirePayment && (
                        <FormField
                          name="requirePayment"
                          className="col-span-2"
                        >
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between w-full">
                              <label className="text-black/65 dark:text-white text-sm">
                                {t("settings.require_payment")}
                              </label>
                              <Switch
                                checked={values.requirePayment}
                                onCheckedChange={(checked) =>
                                  setFieldValues({ requirePayment: checked })
                                }
                              />
                            </div>
                            {values.requirePayment && (
                              <div className="mt-2 flex justify-end">
                                <Input
                                  className="h-9 w-full max-w-36 text-right tabular-nums"
                                  type="number"
                                  min={1}
                                  step={1}
                                  max={999}
                                  placeholder={t("settings.pricePlaceholder")}
                                  value={values.viewPrice}
                                  onChange={(value) =>
                                    setFieldValues({
                                      viewPrice: Number(value.target.value),
                                    })
                                  }
                                />
                              </div>
                            )}
                          </div>
                        </FormField>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-12 max-w-xl flex justify-center items-center mx-auto gap-8">
                  <Button
                    variant="default"
                    type="button"
                    onClick={() => setShowPreview(true)}
                    className="w-full h-11 rounded-full"
                  >
                    {t("actions.preview")}
                  </Button>
                  <Button
                    type="submit"
                    loading={isSubmitting}
                    variant="default"
                    className="w-full h-11 rounded-full"
                  >
                    {isEditMode ? t("actions.update") : t("actions.publish")}
                  </Button>
                </div>
              </Form>
            )}
          </div>
        </div>
      </div>

      <Dialog open={showCoverEditor} onOpenChange={setShowCoverEditor}>
        <DialogContent className="max-w-2xl pt-4!">
          <DialogHeader className="p-0">
            <DialogTitle className="text-sm">{t("cover.crop")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            {selectedCoverImage && (
              <>
                <div
                  className="w-full aspect-21/9 overflow-hidden cursor-move touch-none"
                  onWheel={handleCoverWheel}
                >
                  <AvatarEditor
                    ref={coverEditorRef}
                    image={selectedCoverImage}
                    width={840}
                    height={360}
                    border={20}
                    borderRadius={0}
                    color={[0, 0, 0, 0.6]}
                    scale={coverScale}
                    rotate={0}
                    style={{ width: "100%", height: "100%" }}
                  />
                </div>
                <p className="text-xs text-gray-500 text-center">
                  {t("cover.cropHint")}
                </p>
                <div className="flex gap-3 w-full">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={handleCancelCoverEdit}
                    disabled={coverUploading}
                    className="flex-1 rounded-lg h-9"
                  >
                    {tc("cancel")}
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="md"
                    onClick={handleSaveCover}
                    loading={coverUploading}
                    className="flex-1 rounded-lg h-9"
                  >
                    {tc("confirm")}
                  </Button>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <>
          <DialogOverlay className="bg-black/65 backdrop-blur-sm" />
          <DialogContent
            showClose={false}
            className="fixed inset-0 max-h-none max-w-none translate-x-0 translate-y-0 border-0 bg-transparent p-0 shadow-none"
          >
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
              <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
                <Button
                  type="button"
                  variant="primary"
                  className="rounded-full size-8 p-2!"
                  onClick={() => setShowPreview(false)}
                >
                  <X />
                </Button>
              </div>
              <div className="relative flex h-full w-full max-w-6xl items-center justify-center overflow-hidden rounded-[28px]">
                <div className="pointer-events-none absolute inset-0" />
                <div className="relative flex h-full w-full items-center justify-center p-6">
                  <div className="relative w-full max-w-90 rounded-[38px] border-[6px] border-white/85 bg-[#f5f7fb] p-2 shadow-[0_28px_80px_rgba(15,23,42,0.22)] dark:border-white/15 dark:bg-[#0f1724] aspect-9/16">
                    <div className="absolute left-1/2 top-2 h-1.5 w-24 -translate-x-1/2 rounded-full bg-black/12 dark:bg-white/12 z-10" />
                    <div className="overflow-hidden rounded-[30px] bg-card h-full">
                      <div className="h-full overflow-y-auto">
                        {values.cover && (
                          <div className="relative aspect-21/9 w-full overflow-hidden bg-muted">
                            <ImageWithFallback
                              src={values.cover}
                              alt={values.title || t("title")}
                              fill
                              sizes="360px"
                              className="object-cover"
                            />
                          </div>
                        )}
                        <div className="space-y-4 px-4 py-4 h-full">
                          <div>
                            <h2 className="text-lg font-bold leading-7 text-foreground">
                              {values.title || t("form.titlePlaceholder")}
                            </h2>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="relative h-10 w-10 overflow-hidden rounded-full bg-muted">
                              {currentUser?.avatar ? (
                                <ImageWithFallback
                                  src={currentUser.avatar}
                                  alt={
                                    currentUser.nickname ||
                                    currentUser.username ||
                                    "User"
                                  }
                                  fill
                                  sizes="40px"
                                  className="object-cover"
                                />
                              ) : null}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-foreground">
                                {currentUser?.nickname ||
                                  currentUser?.username ||
                                  t("title")}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {selectedParentCategory?.label}
                                {selectedChildCategory?.label
                                  ? ` · ${selectedChildCategory.label}`
                                  : ""}
                              </div>
                            </div>
                          </div>
                          {previewHtml ? (
                            <div
                              className="ql-editor px-0! pb-2!"
                              dangerouslySetInnerHTML={{ __html: previewHtml }}
                            />
                          ) : (
                            <div className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                              {t("form.contentPlaceholder")}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </DialogContent>
        </>
      </Dialog>
      <DownloadDialog
        data={values.downloads || []}
        open={showDownloadDialog}
        onClose={() => setShowDownloadDialog(false)}
        onSubmit={handleDownloadSubmit}
      />
    </div>
  );
}
