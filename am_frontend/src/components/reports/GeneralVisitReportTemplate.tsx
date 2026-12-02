import React from "react";
import { CompanyHeaderLogo } from "./CompanyHeaderLogo";
import { resolveMediaUrl, isVideoMedia } from "@/lib/media";

interface GeneralVisitReportTemplateProps {
  report: {
    id?: string;
    formattedReportId?: string;
    clientName?: string;
    siteName?: string;
    visitDate?: string;
    createdOn?: string;
    officer?: string;
    startTime?: string;
    endTime?: string;
    personVisited?: string;
    reasonOfVisit?: string;
    remark?: string;
    photos?: string[];
    attachments?: string[];
    isNewClient?: boolean;
    customVisitId?: number | null;
  };
  siteIndex?: string | number;
  hideTitle?: boolean;
  hideLogo?: boolean;
  hideHeader?: boolean;
}

export function GeneralVisitReportTemplate({ report, hideTitle = false, hideLogo = false, hideHeader = false }: GeneralVisitReportTemplateProps) {
  const clientName = report?.clientName || "N/A";
  const siteName = report?.siteName || "N/A";
  const visitDate = report?.visitDate || report?.createdOn || "N/A";
  const isNewClient = Boolean(report?.isNewClient || report?.customVisitId);

  const rawPhotos = Array.isArray(report?.photos) ? report.photos : [];
  const rawAttachments = Array.isArray(report?.attachments) ? report.attachments : [];
  const allMedia = Array.from(new Set([...rawPhotos, ...rawAttachments])).filter(Boolean);
  const mediaCount = allMedia.length;

  const formatDateToDMY = (dateStr: string) => {
    if (!dateStr || dateStr === "N/A") return "N/A";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr.replace(/-/g, "/");
      const day = d.getDate().toString().padStart(2, "0");
      const month = (d.getMonth() + 1).toString().padStart(2, "0");
      const year = d.getFullYear().toString().slice(-2);
      return `${day}/${month}/${year}`;
    } catch (e) {
      return dateStr;
    }
  };

  const formatTo12Hour = (time24?: string) => {
    if (!time24 || time24 === "N/A") return "N/A";
    try {
      const [hoursStr, minutesStr] = time24.split(":");
      const hours = parseInt(hoursStr, 10);
      const minutes = parseInt(minutesStr, 10);
      if (isNaN(hours) || isNaN(minutes)) return time24;
      const ampm = hours >= 12 ? "PM" : "AM";
      const hours12 = hours % 12 || 12;
      return `${hours12.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")} ${ampm}`;
    } catch (e) {
      return time24;
    }
  };

  const reportIdStr = report?.formattedReportId || `01-${clientName}-${siteName}-OGV-${formatDateToDMY(visitDate)}`;

  return (
    <div className="report-template-content bg-white text-slate-900 mb-6 p-2">
      {/* PDF Header matching General Visit Report layout */}
      {!hideHeader && (
        <div className="border-b-2 border-[#1e3a8a] pb-4 mb-4">
          {!hideLogo && (
            <CompanyHeaderLogo
              reportOrOfficer={report}
              className="flex items-center gap-3 mb-4"
              imgClassName="h-9 w-auto object-contain max-w-[120px]"
              titleClassName="text-sm font-black tracking-tight text-slate-900 leading-none"
            />
          )}
          <div className="flex justify-between items-end gap-4">
            <div className="flex flex-col min-w-0 shrink max-w-[65%]">
              {!hideTitle && (
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm font-black text-[#1e3a8a] leading-tight uppercase tracking-tight w-fit">
                    FIELD OFFICER GENERAL VISIT REPORT
                  </h1>
                  {isNewClient && (
                    <span className="px-2 py-0.5 text-[9px] font-extrabold bg-purple-600 text-white rounded-full uppercase tracking-wider shadow-2xs">
                      ★ New Client Visit
                    </span>
                  )}
                </div>
              )}
              <span className="text-[10px] font-bold text-slate-800 mt-1 uppercase font-mono break-all">
                REPORT ID : {reportIdStr}
              </span>
            </div>
            <div className="text-right text-[10px] font-bold text-slate-800 leading-normal uppercase font-mono shrink-0 whitespace-nowrap">
              DATE : {formatDateToDMY(visitDate)}
            </div>
          </div>
        </div>
      )}

      {/* General Information Block */}
      <div className="mb-6 pdf-avoid-card">
        <div className="bg-[#1e3a8a] text-white text-[11px] font-extrabold uppercase tracking-wider px-4 py-2 rounded-t-lg border-l-4 border-indigo-400 pdf-section-title flex items-center justify-between">
          <span>General Information</span>
          {isNewClient && (
            <span className="bg-purple-500/30 text-white border border-purple-300/40 text-[9px] font-bold px-2 py-0.5 rounded-full tracking-wider">
              NEW CLIENT ONBOARDING
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 border border-t-0 border-slate-200 bg-slate-50/70 rounded-b-lg">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Client Name</label>
            <span className="text-xs font-semibold text-slate-900 break-words">{clientName}</span>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Site Name</label>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-slate-900 break-words">{siteName}</span>
              {isNewClient && (
                <span className="text-[9px] font-extrabold text-purple-700 bg-purple-100 border border-purple-200 rounded px-1.5 py-0.2">
                  New Client
                </span>
              )}
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Visit Date</label>
            <span className="text-xs font-semibold text-slate-900">{formatDateToDMY(visitDate)}</span>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Visit Type</label>
            <span className="text-xs font-semibold text-slate-900">
              {isNewClient ? "New Client Visit" : "General Visit"}
            </span>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Officer Name</label>
            <span className="text-xs font-semibold text-slate-900 break-words">{report?.officer || "—"}</span>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Check In Time</label>
            <span className="text-xs font-semibold text-slate-900">{formatTo12Hour(report?.startTime || "—")}</span>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Check Out Time</label>
            <span className="text-xs font-semibold text-slate-900">{formatTo12Hour(report?.endTime || "—")}</span>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Media Evidence</label>
            <span className="text-xs font-semibold text-slate-900">
              {mediaCount} {mediaCount === 1 ? "Item" : "Items"}
            </span>
          </div>
        </div>
      </div>

      {/* Section 2: Visit Parameters */}
      <div className="mb-6 pdf-avoid-card">
        <div className="bg-[#1e3a8a] text-white text-[11px] font-extrabold uppercase tracking-wider px-4 py-2 rounded-t-lg border-l-4 border-indigo-400 pdf-section-title">
          Visit Parameters & Scope
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-4 border border-t-0 border-slate-200 bg-slate-50/70 rounded-b-lg">
          <div className="col-span-1">
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Person Visited</label>
            <span className="text-xs font-semibold text-slate-900 break-words">{report?.personVisited || "N/A"}</span>
          </div>
          <div className="col-span-3">
            <label className="block text-[10px] font-bold text-slate-500 uppercase">Reason of Visit</label>
            <span className="text-xs font-medium text-slate-700 whitespace-pre-line break-words">
              {report?.reasonOfVisit || (isNewClient ? "New Client Discussion & Site Survey" : "Routine Inspection")}
            </span>
          </div>
        </div>
      </div>

      {/* Section 3: Notes & Remarks */}
      <div className="mb-6 pdf-avoid-card">
        <div className="bg-[#1e3a8a] text-white text-[11px] font-extrabold uppercase tracking-wider px-4 py-2 rounded-t-lg border-l-4 border-indigo-400 pdf-section-title">
          Remarks & Inspector Notes
        </div>
        <div className="border border-t-0 border-slate-200 rounded-b-lg p-4 bg-slate-50 text-xs text-slate-700 italic whitespace-pre-line shadow-sm break-words">
          {report?.remark || "No remarks recorded."}
        </div>
      </div>

      {/* Photo & Video Evidence Gallery */}
      {mediaCount > 0 && (
        <div className="mb-6 pdf-avoid-card">
          <div className="bg-[#1e3a8a] text-white text-[11px] font-extrabold uppercase tracking-wider px-4 py-2 rounded-t-lg border-l-4 border-indigo-400 pdf-section-title">
            Photo & Video Evidence
          </div>
          <div className="border border-t-0 border-slate-200 rounded-b-lg p-4 bg-slate-50 shadow-sm">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {allMedia.map((mediaItem, pIdx) => {
                const resolvedUrl = resolveMediaUrl(mediaItem);
                const isVideo = isVideoMedia(mediaItem);

                return (
                  <div
                    key={pIdx}
                    className="aspect-square rounded-lg overflow-hidden border border-slate-300 bg-slate-100 flex items-center justify-center shadow-2xs relative group"
                  >
                    {isVideo ? (
                      <video
                        src={resolvedUrl}
                        controls
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={resolvedUrl}
                        alt={`Evidence ${pIdx + 1}`}
                        className="w-full h-full object-cover cursor-pointer transition-transform duration-200 hover:scale-105"
                        onClick={() => window.open(resolvedUrl, "_blank")}
                        onError={(e) => {
                          const target = e.currentTarget;
                          target.onerror = null;
                          target.src = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2'><rect width='18' height='18' x='3' y='3' rx='2'/><circle cx='9' cy='9' r='2'/><path d='m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'/></svg>";
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
