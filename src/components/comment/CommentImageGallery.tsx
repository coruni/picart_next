"use client";

import type { DtoImageDto } from "@/api/types.gen";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { cn } from "@/lib";
import { getImageUrl } from "@/components/shared/ImageWithFallback";
import type { ImageInfo } from "@/types/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { Swiper as SwiperType } from "swiper";
import { FreeMode } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";

import "swiper/css";

const COMMENT_IMAGE_MAX_WIDTH = 320;
const COMMENT_IMAGE_MAX_HEIGHT = 180;

type CommentImageGalleryProps = {
  images: (string | ImageInfo | DtoImageDto)[];
  imageAltPrefix: string;
  className?: string;
  singleImageClassName?: string;
  multiImageClassName?: string;
  prevButtonClassName?: string;
  onOpenImageViewer: (
    images: string[],
    index?: number,
    zIndexClassName?: string,
  ) => void;
  compact?: boolean;
  edgePadding?: boolean;
  contentOffset?: boolean;
};

export function CommentImageGallery({
  images,
  imageAltPrefix,
  className,
  singleImageClassName,
  multiImageClassName,
  prevButtonClassName,
  onOpenImageViewer,
  compact = false,
  edgePadding = true,
  contentOffset = true,
}: CommentImageGalleryProps) {
  const tImageViewer = useTranslations("imageViewer");
  const swiperRef = useRef<SwiperType | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const getDisplaySize = (image: string | ImageInfo | DtoImageDto) => {
    if (typeof image === "string" || !("width" in image) || image.width <= 0 || image.height <= 0) {
      return {
        width: COMMENT_IMAGE_MAX_WIDTH,
        height: COMMENT_IMAGE_MAX_HEIGHT,
      };
    }

    const scale = Math.min(
      COMMENT_IMAGE_MAX_WIDTH / image.width,
      COMMENT_IMAGE_MAX_HEIGHT / image.height,
      1,
    );

    return {
      width: Math.max(1, Math.round(image.width * scale)),
      height: Math.max(1, Math.round(image.height * scale)),
    };
  };

  const syncSwiperNavState = (swiper: SwiperType) => {
    const wrapperWidth = swiper.wrapperEl?.scrollWidth || 0;
    const containerWidth = swiper.el?.clientWidth || swiper.width || 0;
    const hasOverflow = wrapperWidth > containerWidth + 1;

    setCanScrollPrev(hasOverflow && !swiper.isBeginning);
    setCanScrollNext(hasOverflow && !swiper.isEnd);
  };

  // Convert images to URLs (use small size for comments)
  const imageUrls = images.map((img) =>
    typeof img === "string" ? img : getImageUrl(img, "small"),
  );
  const originalUrls = images.map((img) =>
    typeof img === "string" ? img : getImageUrl(img, "original"),
  );

  if (!imageUrls.length) {
    return null;
  }

  if (imageUrls.length === 1) {
    const singleImageSize = getDisplaySize(images[0]);

    return (
      <div
        className={cn(
          contentOffset && !compact && "pl-17 md:pl-19",
          compact && "pl-17",
          className,
        )}
      >
        <button
          type="button"
          className="inline-block max-w-full cursor-pointer overflow-hidden rounded-xl bg-muted"
          onClick={(e) => {
            e.stopPropagation();
            onOpenImageViewer(originalUrls, 0);
          }}
        >
          <ImageWithFallback
            draggable={false}
            src={imageUrls[0]}
            alt={`${imageAltPrefix} 1`}
            width={singleImageSize.width}
            height={singleImageSize.height}
            className={cn(
              "block h-full! w-full! max-h-45 max-w-80 object-contain",
              singleImageClassName,
            )}
          />
        </button>
      </div>
    );
  }

  return (
    <div className={cn("group relative", className)}>
      <Swiper
        className={cn(compact && edgePadding && "px-4")}
        modules={[FreeMode]}
        onSwiper={(swiper) => {
          swiperRef.current = swiper;
          requestAnimationFrame(() => {
            syncSwiperNavState(swiper);
          });
        }}
        freeMode={{
          enabled: true,
          sticky: true,
          momentumBounce: false,
        }}
        slidesPerView="auto"
        spaceBetween={12}
        onSlideChange={syncSwiperNavState}
        onResize={syncSwiperNavState}
        onUpdate={syncSwiperNavState}
        onAfterInit={syncSwiperNavState}
        onSetTranslate={syncSwiperNavState}
        onTransitionEnd={syncSwiperNavState}
        onTouchEnd={syncSwiperNavState}
        onSliderMove={syncSwiperNavState}
        onFromEdge={(swiper) => {
          syncSwiperNavState(swiper);
        }}
      >
        {imageUrls.map((imageUrl, index) => {
          const imageSize = getDisplaySize(images[index]);

          return (
            <SwiperSlide
              key={`${imageAltPrefix}-${index}`}
              className={cn(
                "w-auto!",
                index === 0 && contentOffset && "pl-17",
                !compact && index === 0 && contentOffset && "md:pl-19",
              )}
            >
              <button
                type="button"
                className="block cursor-pointer overflow-hidden rounded-xl bg-muted"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenImageViewer(originalUrls, index);
                }}
              >
                <ImageWithFallback
                  src={imageUrl}
                  alt={`${imageAltPrefix} ${index + 1}`}
                  width={imageSize.width}
                  height={imageSize.height}
                  className={cn(
                    "block h-full! w-full! max-h-45 max-w-80 object-contain",
                    multiImageClassName,
                  )}
                />
              </button>
            </SwiperSlide>
          );
        })}
      </Swiper>
      {canScrollPrev ? (
        <button
          type="button"
          className={cn(
            "absolute left-2 top-1/2 z-8 hidden size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-black/70 md:group-hover:flex md:group-hover:opacity-100",
            prevButtonClassName,
          )}
          onClick={(e) => {
            e.stopPropagation();
            swiperRef.current?.slidePrev();
          }}
          aria-label={tImageViewer("prev")}
        >
          <ChevronLeft className="size-4" />
        </button>
      ) : null}
      {canScrollNext ? (
        <button
          type="button"
          className="absolute right-2 top-1/2 z-8 hidden size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-black/70 md:group-hover:flex md:group-hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            swiperRef.current?.slideNext();
          }}
          aria-label={tImageViewer("next")}
        >
          <ChevronRight className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
