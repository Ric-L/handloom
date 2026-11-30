import React, { useState } from "react";
import {
  FileText,
  Download,
  Calendar,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  FileCheck,
  Megaphone,
} from "lucide-react";
import {
  OFFICIAL_NOTICES,
  PROJECT_UPDATES,
  ProjectNotice,
  ProjectUpdate,
  generateOfficialNoticePDF,
} from "../lib/noticeDocuments";
import { Badge, Button, Modal, SearchInput, EmptyState } from "./ui";

export const NotificationCentre: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"notices" | "updates">("notices");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<ProjectNotice | null>(null);
  const [selectedUpdate, setSelectedUpdate] = useState<ProjectUpdate | null>(null);

  const categories = ["ALL", "Admission", "DBT & Finance", "Verification", "Schedule", "Policy"];

  const filteredNotices = OFFICIAL_NOTICES.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.refNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.summary.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = selectedCategory === "ALL" || item.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const filteredUpdates = PROJECT_UPDATES.filter((item) => {
    return (
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.tag.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.content.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const handleDownloadNotice = (notice: ProjectNotice) => {
    setDownloadingId(notice.id);
    try {
      generateOfficialNoticePDF(notice);
    } catch (err) {
      console.error("Failed to generate notice PDF:", err);
    } finally {
      setTimeout(() => setDownloadingId(null), 600);
    }
  };

  return (
    <section id="notification-centre" className="scroll-mt-20 py-14 bg-[#FAF6EE] border-y border-[#D9C5A3]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-6 border-b border-[#D9C5A3]">
          <div className="space-y-2">
            <Badge variant="success">
              <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Information Dissemination Portal</span>
            </Badge>
            <h2 className="font-serif text-2xl sm:text-3xl text-[#3B3028] tracking-tight">
              Project Notification &amp; Announcement Centre
            </h2>
            <p className="text-sm text-[#6E5D50] max-w-2xl">
              Admission circulars, training notices, stipend directives, and field announcements issued by Manipur Handloom &amp; Handicrafts Development Corporation Ltd. (MHHDC).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-2 rounded-xl bg-white border border-[#D9C5A3] flex items-center gap-2 text-xs">
              <FileText className="w-4 h-4 text-[#8B5E3C]" aria-hidden="true" />
              <span className="font-medium text-[#6E5D50]">Gazette Circulars:</span>
              <span className="font-bold text-[#3B3028]">{OFFICIAL_NOTICES.length} Issued</span>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white border border-[#D9C5A3] flex items-center gap-2 text-xs">
              <Sparkles className="w-4 h-4 text-[#5C6B45]" aria-hidden="true" />
              <span className="font-medium text-[#6E5D50]">Field Updates:</span>
              <span className="font-bold text-[#3B3028]">{PROJECT_UPDATES.length} Live</span>
            </div>
          </div>
        </div>

        {/* Tab Switcher & Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div role="tablist" aria-label="Notification sections" className="inline-flex p-1.5 bg-[#EDE3D2] rounded-xl border border-[#D9C5A3] max-w-md w-full">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "notices"}
              onClick={() => setActiveTab("notices")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-semibold text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === "notices"
                  ? "bg-[#8B5E3C] text-[#F5EFE3] shadow-sm"
                  : "text-[#6E5D50] hover:text-[#3B3028]"
              }`}
            >
              <FileCheck className="w-4 h-4" aria-hidden="true" />
              <span>Official Notices</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                  activeTab === "notices" ? "bg-white/20 text-[#F5EFE3]" : "bg-white text-[#8B5E3C] border border-[#D9C5A3]"
                }`}
              >
                {OFFICIAL_NOTICES.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "updates"}
              onClick={() => setActiveTab("updates")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-semibold text-xs sm:text-sm transition-all cursor-pointer ${
                activeTab === "updates"
                  ? "bg-[#8B5E3C] text-[#F5EFE3] shadow-sm"
                  : "text-[#6E5D50] hover:text-[#3B3028]"
              }`}
            >
              <Megaphone className="w-4 h-4" aria-hidden="true" />
              <span>Project Updates</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                  activeTab === "updates" ? "bg-white/20 text-[#F5EFE3]" : "bg-white text-[#5C6B45] border border-[#D9C5A3]"
                }`}
              >
                {PROJECT_UPDATES.length}
              </span>
            </button>
          </div>

          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            label={activeTab === "notices" ? "Search official notices" : "Search project updates"}
            placeholder={
              activeTab === "notices"
                ? "Search notice title, ref code, or keyword..."
                : "Search project updates & news..."
            }
            className="flex-1 max-w-md"
            inputClassName="bg-white py-2.5"
          />
        </div>

        {/* Tab 1: Notices View */}
        {activeTab === "notices" && (
          <div>
            <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6">
              <span className="text-xs font-bold text-[#6E5D50] uppercase tracking-wider shrink-0 mr-1">
                Filter Category:
              </span>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`text-xs px-3.5 py-1.5 rounded-lg font-semibold transition shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-[#3B3028] text-[#F5EFE3] shadow-sm"
                      : "bg-white text-[#6E5D50] border border-[#D9C5A3] hover:bg-[#EDE3D2] hover:text-[#3B3028]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {filteredNotices.length === 0 ? (
              <EmptyState
                icon={<FileText className="w-5 h-5" />}
                title="No matching official notices"
                description="No official notices match your current search or category filter."
                actionLabel="Reset All Filters"
                onAction={() => {
                  setSearchQuery("");
                  setSelectedCategory("ALL");
                }}
              />
            ) : (
              <div className="space-y-3.5">
                {filteredNotices.map((notice) => (
                  <div
                    key={notice.id}
                    className="group bg-white rounded-2xl border border-[#D9C5A3] hover:border-[#8B5E3C] hover:shadow-md transition-all duration-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <Badge variant="primary" className="font-mono">
                          {notice.refNo}
                        </Badge>
                        <Badge variant="neutral">{notice.category}</Badge>
                        {notice.isNew && (
                          <Badge variant="warning">
                            <Sparkles className="w-3 h-3" aria-hidden="true" /> NEW
                          </Badge>
                        )}
                        <span className="text-xs text-[#6E5D50] flex items-center gap-1 ml-auto md:ml-2">
                          <Calendar className="w-3 h-3" aria-hidden="true" /> {notice.date}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedNotice(notice)}
                        className="text-left font-serif text-lg font-bold text-[#3B3028] group-hover:text-[#8B5E3C] cursor-pointer transition-colors leading-snug"
                      >
                        {notice.title}
                      </button>

                      <p className="mt-1.5 text-xs text-[#6E5D50] line-clamp-2">{notice.summary}</p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-[#6E5D50]">
                        <span className="font-medium text-[#3B3028]">Issued by: {notice.signedBy}</span>
                        <span aria-hidden="true">•</span>
                        <span>Gazette Document Size: {notice.fileSize}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#E9DEC8]">
                      <Button variant="outline" size="sm" onClick={() => setSelectedNotice(notice)}>
                        <span>View Summary</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Button>

                      <Button
                        variant="primary"
                        size="sm"
                        loading={downloadingId === notice.id}
                        onClick={() => handleDownloadNotice(notice)}
                      >
                        {downloadingId !== notice.id && <Download className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{downloadingId === notice.id ? "Generating PDF..." : "Download PDF"}</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Updates View */}
        {activeTab === "updates" && (
          <div>
            {filteredUpdates.length === 0 ? (
              <EmptyState
                icon={<Megaphone className="w-5 h-5" />}
                title="No matching updates"
                description="No project updates match your current search term."
                actionLabel="Show All Updates"
                onAction={() => setSearchQuery("")}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredUpdates.map((update) => (
                  <div
                    key={update.id}
                    className="bg-white rounded-2xl border border-[#D9C5A3] hover:border-[#8B5E3C] hover:shadow-md transition-all p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <Badge variant="primary">{update.tag}</Badge>
                        {update.isHot && (
                          <Badge variant="danger">
                            <Sparkles className="w-3 h-3" aria-hidden="true" /> LATEST
                          </Badge>
                        )}
                        <span className="text-xs text-[#6E5D50] ml-auto flex items-center gap-1">
                          <Calendar className="w-3 h-3" aria-hidden="true" /> {update.date}
                        </span>
                      </div>

                      <h3 className="font-serif text-lg font-bold text-[#3B3028] leading-snug mb-2">
                        {update.title}
                      </h3>

                      <p className="text-xs text-[#6E5D50] leading-relaxed line-clamp-3 mb-4">{update.content}</p>
                    </div>

                    <div className="pt-3 border-t border-[#E9DEC8] flex items-center justify-between text-xs">
                      <span className="text-[#6E5D50] font-medium text-[11px] truncate max-w-[170px]">
                        {update.author}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedUpdate(update)}
                        className="text-[#8B5E3C] font-bold hover:text-[#734C30] flex items-center gap-1 text-xs shrink-0 cursor-pointer"
                      >
                        <span>Read Full Story</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Notice Detail Modal */}
      <Modal
        isOpen={Boolean(selectedNotice)}
        onClose={() => setSelectedNotice(null)}
        size="2xl"
        eyebrow="MHHDC Admission Circular"
        title={selectedNotice?.title}
        subtitle={
          selectedNotice
            ? `${selectedNotice.refNo} • ${selectedNotice.date} • ${selectedNotice.category}`
            : undefined
        }
        headerIcon={<ShieldCheck className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-6 space-y-5 text-sm text-[#3B3028]"
        footer={
          selectedNotice && (
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button variant="outline" size="sm" onClick={() => setSelectedNotice(null)}>
                Close
              </Button>
              <Button variant="primary" size="sm" onClick={() => handleDownloadNotice(selectedNotice)}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download Official PDF Circular</span>
              </Button>
            </div>
          )
        }
      >
        {selectedNotice && (
          <>
            <div className="bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5E3C] mb-1 flex items-center gap-1.5">
                <FileCheck className="w-4 h-4" aria-hidden="true" />
                <span>Notice Summary</span>
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed text-[#3B3028] font-medium">
                {selectedNotice.summary}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6E5D50] mb-2">
                Admission Context &amp; Terms
              </h4>
              <p className="text-xs leading-relaxed text-[#6E5D50]">
                This admission circular is issued by Manipur Handloom &amp; Handicrafts Development Corporation Ltd. (MHHDC) for residential skill training programmes conducted under its allocated PM VIKAS Scheme quota. Training centres and applicants are advised to follow the details outlined in the notice PDF.
              </p>
            </div>

            <div className="border-t border-[#E9DEC8] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6E5D50]">
              <div>
                <span className="font-bold text-[#3B3028]">Competent Authority:</span>
                <p className="text-[11px]">{selectedNotice.signedBy}</p>
              </div>
              <div className="sm:text-right">
                <span className="font-bold text-[#3B3028]">Gazette Size:</span>
                <p className="text-[11px]">{selectedNotice.fileSize} (Authentic Vector PDF)</p>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* Update Detail Modal */}
      <Modal
        isOpen={Boolean(selectedUpdate)}
        onClose={() => setSelectedUpdate(null)}
        size="xl"
        eyebrow={selectedUpdate?.tag || "Field Update"}
        title={selectedUpdate?.title}
        subtitle={selectedUpdate?.date}
        headerIcon={<Megaphone className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-6 space-y-4"
        footer={
          selectedUpdate && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E5D50]">
              <span className="font-semibold text-[#3B3028]">Disseminated by: {selectedUpdate.author}</span>
              <Button variant="primary" size="sm" onClick={() => setSelectedUpdate(null)}>
                Done
              </Button>
            </div>
          )
        }
      >
        {selectedUpdate && (
          <div className="p-4 bg-[#FAF6EE] rounded-xl border border-[#D9C5A3] text-xs sm:text-sm text-[#3B3028] leading-relaxed">
            {selectedUpdate.content}
          </div>
        )}
      </Modal>
    </section>
  );
};
