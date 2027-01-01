"use client";

import { decorationControllerGetMyDecorations } from "@/api/sdk.gen";
import type { DecorationControllerGetMyDecorationsResponse } from "@/api/types.gen";
import AvatarBanner from "@/assets/images/account/decoration/assets_avatar_frame_banner.png";
import { MODAL_IDS } from "@/lib/modal-helpers";
import { formatDate } from "@/lib/utils";
import { useModalStore } from "@/stores/useModalStore";
import { CheckCircle2Icon, ChevronRight, Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ImageWithFallback } from "../shared/ImageWithFallback";
type Decoration =
  NonNullable<NonNullable<DecorationControllerGetMyDecorationsResponse["data"]>["list"]>[number];

export function AvatarFrameList() {
  const t = useTranslations("decorationPage");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [decorations, setDecorations] = useState<Decoration[]>([]);
  const [loading, setLoading] = useState(false);
  const openModal = useModalStore((state) => state.openModal);

  const handleAvatarFrameClick = (decorationId?: string) => {
    openModal(MODAL_IDS.AVATAR_FRAME, { avatarFrameId: decorationId });
  };

  useEffect(() => {
    const fetchDecorations = async () => {
      setLoading(true);
      try {
        const response = await decorationControllerGetMyDecorations({
          query: {
            type: "avatar_frame",
          },
        });

        if (response.data?.data) {
          setDecorations(response.data.data.list ?? []);
        }
      } catch (error) {
        console.error("Failed to fetch decorations:", error);
        setDecorations([]);
      } finally {
        setLoading(false);
      }
    };

    fetchDecorations();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <div className="text-secondary">{tc("loading")}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div
        className="mb-4"
        onClick={() => handleAvatarFrameClick(decorations[0]?.decoration?.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            handleAvatarFrameClick(decorations[0]?.decoration?.id);
          }
        }}
      >
        <div
          className="flex h-20 w-full items-center justify-between gap-4 rounded-xl bg-no-repeat px-4 cursor-pointer"
          style={{
            backgroundColor: "#E6F5FF",
            backgroundImage: `linear-gradient(to left, transparent min(125px, 38%), #E6F5FF min(270px, 62%)), url(${AvatarBanner.src})`,
            backgroundSize: "100% 100%, auto 100%",
            backgroundPosition: "center, right -112px center",
          }}
        >
          <div className="flex flex-col">
            <span className="text-xl font-bold text-slate-800">
              {t("types.avatarFrame")}
            </span>
            <span className="text-xs text-slate-600">
              {t("ownedHint", { count: decorations.length })}
            </span>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#3db8f566] text-white">
            <ChevronRight size={16} />
          </div>
        </div>
      </div>
      <div
        className="flex-1 overflow-y-scroll"
        style={{ scrollbarWidth: "none" }}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {decorations.map((decoration) => (
            <div
              className="flex h-24 md:h-31 items-stretch cursor-pointer gap-2 group"
              key={decoration?.id}
              onClick={() => handleAvatarFrameClick(decoration.decoration?.id)}
            >
              <div className="flex items-center justify-center aspect-square rounded-xl bg-background relative shrink-0">
                <ImageWithFallback
                  fill
                  src={decoration.decoration?.image_url}
                  alt={decoration.decoration?.name ?? ""}
                  className="object-cover p-4"
                />
                {decoration.is_using && (
                  <div className=" absolute top-2 right-2">
                    <CheckCircle2Icon size={16} className="text-primary" />
                  </div>
                )}
              </div>
              <div className="flex-1 p-2 relative flex flex-col">
                <h3 className="text-sm group-hover:text-primary">
                  {decoration.decoration?.name}
                </h3>
                <div className="flex items-center mt-auto text-secondary  text-xs gap-1">
                  <Clock size={12} />
                  <span>
                    {decoration.expires_at
                      ? formatDate(decoration.expires_at, locale)
                      : t("permanent")}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
