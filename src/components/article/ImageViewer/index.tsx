"use client";

/* eslint-disable @next/next/no-img-element */

import ImageBlock from "@/assets/images/placeholder/image_blocked.webp";
import { cn } from "@/lib";
import { ArticleDetail, ArticleList } from "@/types";
import { getImageUrl, type ImageInfo } from "@/types/image";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { ComponentType, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactDOMServer from "react-dom/server";
import Viewer from "viewerjs";
import "viewerjs/dist/viewer.css";
import { ImageComment } from "./imageComment";
import { cleanupViewerCustomUI, setupViewerCustomUI } from "./imageViewerUI";

// Global stack to track active ImageViewer instances for ESC key handling
const viewerStack: number[] = [];
let viewerIdCounter = 0;

type Article = ArticleList[number] | ArticleDetail;
type ImageViewerProps = {
  article?: Article;
  images: (string | ImageInfo)[];
  initialIndex?: number;
  initialPanelExpanded?: boolean;
  visible: boolean;
  onClose: () => void;
  onChange?: (index: number) => void;
  alt?: string;
  enableSidePanel?: boolean;
  zIndexClassName?: string;
  disableMobileHistory?: boolean;
};

const renderIcon = (
  Icon: ComponentType<{ size?: number; className?: string }>,
  className?: string,
  size: number = 24,
) => {
  return ReactDOMServer.renderToStaticMarkup(
    <Icon size={size} className={className} />,
  );
};

export function ImageViewer({
  article,
  images,
  initialIndex = 0,
  initialPanelExpanded = false,
  visible,
  onClose,
  onChange,
  alt = "Image",
  enableSidePanel = true,
  zIndexClassName = "z-300!",
  disableMobileHistory = false,
}: ImageViewerProps) {
  const t = useTranslations("imageViewer");
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // 处理被屏蔽的图片，替换为占位图
  const processedImages = useMemo(
    () => images.map((image) => {
      const src = getImageUrl(image, "large");
      return src === "/images/blocked.webp" ? ImageBlock.src : src;
    }),
    [images],
  );

  const thumbnailImages = useMemo(
    () => images.map((image) => {
      const src = getImageUrl(image, "small");
      return src === "/images/blocked.webp" ? ImageBlock.src : src;
    }),
    [images],
  );

  const viewerRef = useRef<Viewer | null>(null);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  const [originalStates, setOriginalStates] = useState<Record<number, "loading" | "loaded" | "error">>({});
  const originalRequestsRef = useRef(new Map<number, HTMLImageElement>());

  const loadOriginal = () => {
    const viewer = viewerRef.current;
    const index = currentIndex;
    const source = containerRef.current?.querySelectorAll("img")[index];
    const original = getImageUrl(images[index], "original");
    if (!viewer || !source || !original || originalRequestsRef.current.has(index)) return;

    const request = new window.Image();
    originalRequestsRef.current.set(index, request);
    setOriginalStates((states) => ({ ...states, [index]: "loading" }));
    request.onload = () => {
      if (originalRequestsRef.current.get(index) !== request || viewerRef.current !== viewer) return;
      originalRequestsRef.current.delete(index);
      const activeIndex = (viewer as Viewer & { index: number }).index;
      source.src = original;
      source.setAttribute("data-src", original);
      viewer.update();
      viewer.view(activeIndex);
      setOriginalStates((states) => ({ ...states, [index]: "loaded" }));
    };
    request.onerror = () => {
      if (originalRequestsRef.current.get(index) !== request) return;
      originalRequestsRef.current.delete(index);
      setOriginalStates((states) => ({ ...states, [index]: "error" }));
    };
    request.src = original;
  };
  const isShownRef = useRef(false);
  const pendingIndexRef = useRef(initialIndex);
  const panelExpandedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onChangeRef = useRef(onChange);
  const resizeFrameRef = useRef<number | null>(null);
  const viewerIdRef = useRef<number>(0);
  const mobileHistoryTokenRef = useRef<string | null>(null);
  const mobilePopStateHandlerRef = useRef<(() => void) | null>(null);
  const isClosingFromPopStateRef = useRef(false);

  // Sync pendingIndexRef with initialIndex prop changes
  useEffect(() => {
    pendingIndexRef.current = initialIndex;
  }, [initialIndex]);

  const [panelExpanded, setPanelExpanded] = useState(initialPanelExpanded);
  const [viewerMounted, setViewerMounted] = useState(visible);
  const [panelContentVisible, setPanelContentVisible] = useState(false);
  const totalImages = images.length;

  const isMobileViewport = () => window.innerWidth < 768;

  const getSafeIndex = useCallback(
    (index: number) => {
      if (totalImages <= 0) return 0;
      return Math.min(Math.max(index, 0), totalImages - 1);
    },
    [totalImages],
  );

  useEffect(() => {
    panelExpandedRef.current = panelExpanded;
  }, [panelExpanded]);

  useEffect(() => {
    if (!visible) {
      setPanelExpanded(initialPanelExpanded);
      panelExpandedRef.current = initialPanelExpanded;
    }
  }, [initialPanelExpanded, visible]);

  // Defer panel content rendering until panel is expanded
  useEffect(() => {
    if (panelExpanded) {
      setPanelContentVisible(true);
    }
  }, [panelExpanded]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!isMobileViewport() || disableMobileHistory) {
      return;
    }

    if (visible && !mobileHistoryTokenRef.current) {
      const token =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;

      mobileHistoryTokenRef.current = token;
      window.history.pushState(
        { ...(window.history.state ?? {}), __imageViewerToken: token },
        "",
      );

      const handlePopState = () => {
        if (!mobileHistoryTokenRef.current) {
          return;
        }

        mobileHistoryTokenRef.current = null;
        isClosingFromPopStateRef.current = true;
        onCloseRef.current();

        window.setTimeout(() => {
          isClosingFromPopStateRef.current = false;
        }, 0);
      };

      mobilePopStateHandlerRef.current = handlePopState;
      window.addEventListener("popstate", handlePopState);
      return;
    }

    if (!visible && mobileHistoryTokenRef.current) {
      const handlePopState = mobilePopStateHandlerRef.current;
      if (handlePopState) {
        window.removeEventListener("popstate", handlePopState);
        mobilePopStateHandlerRef.current = null;
      }

      const tokenInHistory = mobileHistoryTokenRef.current;
      if (
        tokenInHistory &&
        !isClosingFromPopStateRef.current &&
        window.history.state?.__imageViewerToken === tokenInHistory
      ) {
        mobileHistoryTokenRef.current = null;
        window.history.back();
      }

      return;
    }

    return () => {
      const handlePopState = mobilePopStateHandlerRef.current;
      if (handlePopState) {
        window.removeEventListener("popstate", handlePopState);
        mobilePopStateHandlerRef.current = null;
      }
    };
  }, [visible, disableMobileHistory]);

  const getCurrentIndex = useCallback(() => {
    const viewer = viewerRef.current as Viewer & { index?: number };
    return typeof viewer?.index === "number" ? viewer.index : 0;
  }, []);

  const openViewerInstance = useCallback(
    (index: number) => {
      const safeIndex = getSafeIndex(index);
      pendingIndexRef.current = safeIndex;

      // Defer state update to avoid blocking
      setTimeout(() => {
        setViewerMounted(true);

        if (!viewerRef.current) return;

        requestAnimationFrame(() => {
          if (!viewerRef.current) return;

          if (!isShownRef.current) {
            // First time showing - show() will trigger shown() callback
            // which sets up UI. We need to wait for it to complete before
            // calling view() to switch to the correct image.
            viewerRef.current.show();

            // Defer view() to next-next frame to ensure shown() has completed
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                if (!viewerRef.current) return;
                viewerRef.current.view(safeIndex);
              });
            });
          } else {
            // Already shown - just switch to the image
            viewerRef.current.view(safeIndex);
          }
        });
      }, 0);
    },
    [getSafeIndex],
  );

  const applyCanvasLayout = useCallback(() => {
    const container = viewerContainerRef.current;
    if (!container) return;

    const canvas = container.querySelector(
      ".viewer-canvas",
    ) as HTMLElement | null;
    if (!canvas) return;

    const isMobile = isMobileViewport();
    const leftOffset = isMobile ? 0 : 130;
    const rightOffset = isMobile
      ? 0
      : enableSidePanel && panelExpandedRef.current
        ? 486
        : 96;

    Object.assign(canvas.style, {
      left: `${leftOffset}px`,
      right: `${rightOffset}px`,
      width: "auto",
    });
  }, [enableSidePanel]);

  const applyNavigationButtonLayout = useCallback(() => {
    const container = viewerContainerRef.current;
    if (!container) return;

    const prevButton = container.querySelector(
      ".custom-prev-btn",
    ) as HTMLButtonElement | null;
    const nextButton = container.querySelector(
      ".custom-next-btn",
    ) as HTMLButtonElement | null;

    if (isMobileViewport()) {
      // 移动端：按钮在边缘
      if (prevButton) prevButton.style.left = "0px";
      if (nextButton) nextButton.style.right = "0px";
      return;
    }

    // 桌面端：按钮位置固定，不受侧边栏状态影响
    const defaultOffset = "112px";
    if (prevButton) prevButton.style.left = defaultOffset;
    if (nextButton) nextButton.style.right = defaultOffset;
  }, [enableSidePanel]);

  // Track last active index to avoid updating all thumbnails
  const lastActiveIndexRef = useRef<number>(-1);

  const updateIndexDisplay = useCallback(
    (index: number) => {
      const viewerContainer = viewerContainerRef.current;
      if (!viewerContainer) return;

      const indexDisplay = viewerContainer.querySelector(
        ".custom-index-display span",
      ) as HTMLSpanElement | null;

      if (indexDisplay) {
        indexDisplay.textContent = `${index + 1}/${totalImages}`;
      }

      // Only update previous and current active thumbnails instead of all
      const lastIndex = lastActiveIndexRef.current;
      if (lastIndex !== -1 && lastIndex !== index) {
        const prevThumbnail = viewerContainer.querySelector(
          `.custom-thumbnail-item[data-index="${lastIndex}"]`,
        ) as HTMLElement | null;
        if (prevThumbnail) {
          prevThumbnail.style.borderColor = "rgba(255, 255, 255, 0.3)";
          prevThumbnail.style.opacity = "0.6";
        }
      }

      const activeThumbnail = viewerContainer.querySelector(
        `.custom-thumbnail-item[data-index="${index}"]`,
      ) as HTMLElement | null;

      if (activeThumbnail) {
        activeThumbnail.style.borderColor = "var(--color-primary)";
        activeThumbnail.style.opacity = "1";

        // Defer scrollIntoView to avoid forced reflow
        requestAnimationFrame(() => {
          activeThumbnail.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
          });
        });
      }

      lastActiveIndexRef.current = index;
    },
    [totalImages],
  );

  const getZoomPercentage = useCallback(() => {
    const viewer = viewerRef.current as Viewer & {
      imageData?: { ratio?: number };
    };
    const ratio = viewer?.imageData?.ratio ?? 1;
    return `${Math.round(ratio * 100)}%`;
  }, []);

  const syncToolbarState = useCallback(() => {
    const container = viewerContainerRef.current;
    if (!container) return;

    // Defer DOM update to avoid forced reflow
    requestAnimationFrame(() => {
      const zoomDisplay = container.querySelector(
        ".custom-zoom-display span",
      ) as HTMLSpanElement | null;

      if (zoomDisplay) {
        zoomDisplay.textContent = getZoomPercentage();
      }
    });
  }, [getZoomPercentage]);

  const syncPanelToggleButton = useCallback(() => {
    if (!enableSidePanel) return;

    const container = viewerContainerRef.current;
    if (!container) return;

    const panelToggleBtn = container.querySelector(
      ".custom-panel-toggle-btn",
    ) as HTMLButtonElement | null;

    if (!panelToggleBtn) return;

    panelToggleBtn.innerHTML = renderIcon(
      ChevronLeft,
      cn(
        "transition-transform ease-out",
        panelExpandedRef.current && "rotate-180",
      ),
      18,
    );
    panelToggleBtn.setAttribute(
      "aria-label",
      panelExpandedRef.current ? t("collapsePanel") : t("expandPanel"),
    );
  }, [enableSidePanel, t]);

  const cleanupCustomUI = useCallback(() => {
    const container = viewerContainerRef.current;
    if (!container) return;
    cleanupViewerCustomUI(container);
  }, []);

  const disposeViewerInstance = useCallback(() => {
    originalRequestsRef.current.forEach((request) => {
      request.onload = null;
      request.onerror = null;
    });
    originalRequestsRef.current.clear();
    cleanupCustomUI();

    if (viewerRef.current) {
      viewerRef.current.destroy();
      viewerRef.current = null;
    }

    isShownRef.current = false;
  }, [cleanupCustomUI]);

  const destroyViewerInstance = useCallback((skipHistoryBack = false) => {
    // Only restore body overflow if this viewer is the one that set it
    if (viewerIdRef.current > 0) {
      const currentViewer = document.body.getAttribute("data-viewer-open");
      if (currentViewer === `viewer-${viewerIdRef.current}`) {
        // Check if there are other viewers in stack
        const otherViewers = viewerStack.filter(
          (id) => id !== viewerIdRef.current
        );
        if (otherViewers.length > 0) {
          const nextViewerId = otherViewers[otherViewers.length - 1];
          document.body.setAttribute("data-viewer-open", `viewer-${nextViewerId}`);
        } else {
          document.body.style.overflow = "";
          document.body.removeAttribute("data-viewer-open");
        }
      }
    }

    // Remove this viewer from the stack
    if (viewerIdRef.current > 0) {
      const index = viewerStack.indexOf(viewerIdRef.current);
      if (index > -1) {
        viewerStack.splice(index, 1);
      }
      viewerIdRef.current = 0;
    }
    void skipHistoryBack;
    disposeViewerInstance();
    panelExpandedRef.current = false;
    setPanelExpanded(false);
    setViewerMounted(false);
  }, [disposeViewerInstance]);

  const setupCustomUI = useCallback(() => {
    if (!viewerRef.current || !viewerContainerRef.current) return;

    setupViewerCustomUI({
      viewer: viewerRef.current,
      container: viewerContainerRef.current,
      images: thumbnailImages,
      totalImages,
      alt,
      getCurrentIndex,
      getZoomPercentage,
      applyCanvasLayout,
      applyNavigationButtonLayout,
      updateIndexDisplay,
      syncPanelToggleButton,
      syncToolbarState,
      setPanelExpanded,
      enableSidePanel,
      labels: {
        currentImage: t("currentImage"),
        zoomRatio: t("zoomRatio"),
        prev: t("prev"),
        next: t("next"),
        zoomOut: t("zoomOut"),
        zoomIn: t("zoomIn"),
        fitWidth: t("fitWidth"),
        rotateLeft90: t("rotateLeft90"),
      },
    });
  }, [
    thumbnailImages,
    totalImages,
    alt,
    getCurrentIndex,
    getZoomPercentage,
    applyCanvasLayout,
    applyNavigationButtonLayout,
    updateIndexDisplay,
    syncPanelToggleButton,
    syncToolbarState,
    enableSidePanel,
    t,
  ]);

  useEffect(() => {
    if (!visible) return;

    // Store original body styles
    const originalPaddingRight = document.body.style.paddingRight;
    const originalPaddingLeft = document.body.style.paddingLeft;
    const originalOverflow = document.body.style.overflow;

    // Remove padding styles that viewerjs might add
    const observer = new MutationObserver(() => {
      if (document.body.style.paddingRight) {
        document.body.style.paddingRight = "";
      }
      if (document.body.style.paddingLeft) {
        document.body.style.paddingLeft = "";
      }
    });

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["style"],
    });

    return () => {
      observer.disconnect();
      // Restore original styles
      document.body.style.paddingRight = originalPaddingRight;
      document.body.style.paddingLeft = originalPaddingLeft;
      document.body.style.overflow = originalOverflow;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      requestAnimationFrame(() => {
        destroyViewerInstance();
      });
      return;
    }

    if (!containerRef.current || !viewerContainerRef.current) return;

    disposeViewerInstance();
    setOriginalStates({});
    containerRef.current.querySelectorAll("img").forEach((image, index) => {
      image.src = processedImages[index];
      image.setAttribute("data-src", processedImages[index]);
    });

    viewerRef.current = new Viewer(containerRef.current, {
      inline: false,
      button: false,
      navbar: false,
      title: false,
      backdrop: "static",
      toolbar: {
        zoomIn: 0,
        zoomOut: 0,
        reset: false,
        prev: 0,
        play: 0,
        next: 0,
        oneToOne: 0,
        rotateLeft: 0,
        rotateRight: 0,
        flipHorizontal: 0,
        flipVertical: 0,
      },
      tooltip: false,
      movable: true,
      zoomable: true,
      rotatable: true,
      scalable: true,
      transition: true,
      fullscreen: true,
      keyboard: false, // Disable built-in keyboard to handle ESC ourselves
      loop: true,
      url: "data-src",
      container: viewerContainerRef.current,

      shown() {
        isShownRef.current = true;
        setViewerMounted(true);

        // Push this viewer to the stack when shown
        if (viewerIdRef.current === 0) {
          viewerIdCounter += 1;
          viewerIdRef.current = viewerIdCounter;
        }
        const viewerId = viewerIdRef.current;
        if (viewerStack[viewerStack.length - 1] !== viewerId) {
          viewerStack.push(viewerId);
        }

        // Lock body overflow with unique identifier
        document.body.style.overflow = "hidden";
        document.body.setAttribute("data-viewer-open", `viewer-${viewerId}`);

        // Defer non-critical UI setup to next frame
        requestAnimationFrame(() => {
          setupCustomUI();
          applyCanvasLayout();
          // Note: viewer.view() is called by openViewerInstance, not here
          // to avoid duplicate calls and race conditions
        });
      },

      hide() {
        onCloseRef.current();
      },

      hidden() {
        // Remove this viewer from the stack when hidden
        const index = viewerStack.indexOf(viewerIdRef.current);
        if (index > -1) {
          viewerStack.splice(index, 1);
        }

        // Only restore body overflow if this viewer is the one that set it
        const currentViewer = document.body.getAttribute("data-viewer-open");
        if (currentViewer === `viewer-${viewerIdRef.current}`) {
          // If there are other viewers in stack, let the next one take over
          if (viewerStack.length > 0) {
            const nextViewerId = viewerStack[viewerStack.length - 1];
            document.body.setAttribute("data-viewer-open", `viewer-${nextViewerId}`);
            // Keep overflow hidden, just update the identifier
          } else {
            // No more viewers, restore body
            document.body.style.overflow = "";
            document.body.removeAttribute("data-viewer-open");
          }
        }

        // Skip history.back() since we're already responding to a hide event
        destroyViewerInstance(true);
      },

      view(event) {
        const index = getSafeIndex(event.detail.index);
        pendingIndexRef.current = index;
        setCurrentIndex(index);
        updateIndexDisplay(index);
        syncToolbarState();
        onChangeRef.current?.(index);
      },

      zoom() {
        syncToolbarState();
      },
    });

    openViewerInstance(pendingIndexRef.current);

    // Custom keyboard handler - only react if this viewer is at the top of the stack
    const handleKeyDown = (e: KeyboardEvent) => {
      if (viewerStack[viewerStack.length - 1] !== viewerIdRef.current) {
        return;
      }

      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === "ArrowLeft") {
        e.stopPropagation();
        e.preventDefault();
        const currentIndex = getCurrentIndex();
        viewerRef.current?.view(currentIndex <= 0 ? totalImages - 1 : currentIndex - 1);
        return;
      }

      if (e.key === "ArrowRight") {
        e.stopPropagation();
        e.preventDefault();
        const currentIndex = getCurrentIndex();
        viewerRef.current?.view(currentIndex >= totalImages - 1 ? 0 : currentIndex + 1);
        return;
      }

      if (e.key === "ArrowUp") {
        e.stopPropagation();
        e.preventDefault();
        viewerRef.current?.zoom(0.1);
        return;
      }

      if (e.key === "ArrowDown") {
        e.stopPropagation();
        e.preventDefault();
        viewerRef.current?.zoom(-0.1);
      }
    };

    // Add capture phase listener to intercept before viewerjs
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      destroyViewerInstance();
    };
  }, [
    visible,
    processedImages,
    alt,
    openViewerInstance,
    setupCustomUI,
    disposeViewerInstance,
    destroyViewerInstance,
    applyCanvasLayout,
    getSafeIndex,
    getCurrentIndex,
    syncToolbarState,
    totalImages,
    updateIndexDisplay,
  ]);

  useEffect(() => {
    if (!viewerRef.current || !visible) return;
    openViewerInstance(initialIndex);
  }, [visible, initialIndex, openViewerInstance]);

  useEffect(() => {
    if (!enableSidePanel) return;
    if (!visible || !isShownRef.current) return;

    applyCanvasLayout();
    applyNavigationButtonLayout();
    syncPanelToggleButton();

    const panelEl = panelRef.current;
    if (!panelEl) return;

    const handleTransitionEnd = () => {
      applyCanvasLayout();
      applyNavigationButtonLayout();
      updateIndexDisplay(getSafeIndex(getCurrentIndex()));
      // 不需要触发 update 或 resize，布局调整已经在上面完成
    };

    panelEl.addEventListener("transitionend", handleTransitionEnd);

    return () => {
      panelEl.removeEventListener("transitionend", handleTransitionEnd);
    };
  }, [
    enableSidePanel,
    panelExpanded,
    visible,
    applyCanvasLayout,
    applyNavigationButtonLayout,
    getCurrentIndex,
    getSafeIndex,
    syncPanelToggleButton,
    updateIndexDisplay,
  ]);

  useEffect(() => {
    if (!visible || !viewerRef.current) return;

    const handleResize = () => {
      if (resizeFrameRef.current !== null) {
        cancelAnimationFrame(resizeFrameRef.current);
      }

      resizeFrameRef.current = requestAnimationFrame(() => {
        resizeFrameRef.current = null;
        applyCanvasLayout();
        applyNavigationButtonLayout();
        updateIndexDisplay(getSafeIndex(getCurrentIndex()));
      });
    };

    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);

    return () => {
      if (resizeFrameRef.current !== null) {
        cancelAnimationFrame(resizeFrameRef.current);
        resizeFrameRef.current = null;
      }
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, [
    visible,
    applyCanvasLayout,
    applyNavigationButtonLayout,
    getCurrentIndex,
    getSafeIndex,
    updateIndexDisplay,
  ]);

  return (
    <>
      <div ref={containerRef} className="hidden">
        {processedImages.map((src, index) => (
          <img
            key={`${src}-${index}`}
            src={src}
            data-src={src}
            alt={`${alt} ${index + 1}`}
          />
        ))}
      </div>

      <div
        className={cn(
          "custom-viewer-wrapper fixed inset-0 flex h-full w-full transition-opacity",
          zIndexClassName,
          viewerMounted
            ? "visible opacity-100"
            : "invisible opacity-0",
        )}
      >
        <div
          ref={viewerContainerRef}
          className="relative flex-1 z-1"
          id="left-panel"
        />

        {visible && originalStates[currentIndex] !== "loaded" && getImageUrl(images[currentIndex], "original") &&
          getImageUrl(images[currentIndex], "original") !== processedImages[currentIndex] && (
          <button
            type="button"
            onClick={loadOriginal}
            disabled={originalStates[currentIndex] === "loading"}
            aria-live="polite"
            className="absolute left-1/2 bottom-24 z-10 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white cursor-pointer"
          >
            {t(originalStates[currentIndex] === "loading" ? "loadingOriginal" : originalStates[currentIndex] === "error" ? "retryOriginal" : "loadOriginal")}
          </button>
        )}

        {enableSidePanel && article && (
          <div
            ref={panelRef}
            className={cn(
              "custom-panel relative flex h-screen shrink-0 flex-col overflow-hidden bg-card transition-[width] duration-300 pointer-events-auto",
              zIndexClassName,
              panelExpanded ? "w-97.5" : "w-0",
            )}
            id="right-panel"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onWheel={(e) => {
              // 检查事件是否来自嵌套的 viewer
              const target = e.target as HTMLElement;
              const isFromNestedViewer = target.closest('.custom-viewer-wrapper');

              // 如果事件来自嵌套的 viewer，阻止传播到当前 viewer
              // 这样嵌套 viewer 可以独立处理缩放，不会影响底层 viewer
              if (isFromNestedViewer && isFromNestedViewer !== viewerContainerRef.current?.closest('.custom-viewer-wrapper')) {
                e.stopPropagation();
                return;
              }
            }}
          >
            {panelContentVisible && <ImageComment article={article} commentAvatarClassName="size-8" />}
          </div>
        )}
      </div>
    </>
  );
}
