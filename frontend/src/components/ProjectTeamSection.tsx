import React, { useState } from "react";
import { Users, Mail, Award, ChevronRight } from "lucide-react";
import { Badge, Button, Modal } from "./ui";

interface TeamMember {
  id: string;
  name: string;
  designation: string;
  division: string;
  roleType: "Leadership" | "Admissions" | "Craft Instruction" | "DBT & Operations";
  photo: string;
  experience: string;
  email: string;
  responsibilities: string;
}

const TEAM_MEMBERS: TeamMember[] = [
  {
    id: "tm-01",
    name: "Thokchom Basanta Singh",
    designation: "Managing Director",
    division: "Manipur Handloom & Handicrafts Development Corp. Ltd.",
    roleType: "Leadership",
    photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80",
    experience: "Corporate & Craft Sector Leadership",
    email: "Paona Bazar Head Office • Tel: 0385-245 1495",
    responsibilities: "Overall oversight of MHHDC skill training programmes, training centre partnerships, and strategic execution of training initiatives under the PM VIKAS Scheme.",
  },
  {
    id: "tm-02",
    name: "Dr. Ananya Devi Choudhury",
    designation: "Head of Weaving Technology & Clusters",
    division: "MHHDC Technical Operations Wing",
    roleType: "Leadership",
    photo: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80",
    experience: "19 Years Textile Research & NSQF",
    email: "MHHDC Technical Wing • Imphal 795001",
    responsibilities: "Modernization of jacquard and frame looms, NSQF Level 4 curriculum alignment, and master instructor capacity building.",
  },
  {
    id: "tm-03",
    name: "Shri Kh. Ratan Kumar",
    designation: "Admissions Controller & Registrar",
    division: "MHHDC Artisan Admission & Enrolment Cell",
    roleType: "Admissions",
    photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80",
    experience: "15 Years Academic & Enrolment Administration",
    email: "MHHDC Admissions Desk • Imphal 795001",
    responsibilities: "Supervision of candidate eligibility scrutiny, seat distribution across 9 craft trades, and training centre allotment.",
  },
  {
    id: "tm-04",
    name: "Smt. L. Memcha Devi",
    designation: "Master Craft Instructor",
    division: "Loin Loom & Traditional Weaving Training Unit",
    roleType: "Craft Instruction",
    photo: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=600&q=80",
    experience: "32 Years Traditional Weaving & Master Mentorship",
    email: "MHHDC Craft Studio • Imphal",
    responsibilities: "Direct practical masterclasses in authentic tension back-strap loom weaving, natural plant dye chemistry, and indigenous motif design.",
  },
  {
    id: "tm-05",
    name: "Shri Debabrata Mukherjee",
    designation: "Lead Officer (Stipend & Accounts)",
    division: "MHHDC Finance & DBT Coordination Cell",
    roleType: "DBT & Operations",
    photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80",
    experience: "14 Years Financial & Stipend Operations",
    email: "MHHDC Finance Desk • Paona Bazar",
    responsibilities: "Trainee stipend coordination, Aadhaar-linked bank account cross-verification, and biometric attendance compliance.",
  },
  {
    id: "tm-06",
    name: "Ms. Priyanka Sen",
    designation: "Lead Consultant (Contemporary Design & Marketing)",
    division: "MHHDC Product Innovation & Market Linkage Cell",
    roleType: "Craft Instruction",
    photo: "https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?auto=format&fit=crop&w=600&q=80",
    experience: "11 Years NIFT Alumni / Commercial Fashion",
    email: "MHHDC Design Studio • Imphal",
    responsibilities: "Connecting trained handloom & embroidery batches to retail channels, exhibitions, and commercial craft buyers.",
  },
  {
    id: "tm-07",
    name: "Shri M. Ibobi Meitei",
    designation: "Senior Verification Officer & Field Auditor",
    division: "MHHDC Scrutiny & Document Verification Cell",
    roleType: "Admissions",
    photo: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80",
    experience: "12 Years Field Verification & Document Scrutiny",
    email: "MHHDC Verification Cell • Imphal",
    responsibilities: "Rigorous document verification for Aadhaar, community/minority certificates, residential proofs, and eligibility screening.",
  },
  {
    id: "tm-08",
    name: "Smt. Anita Sharma",
    designation: "Lead Quality Officer & NSQF Assessor",
    division: "MHHDC Skill Assessment & Quality Unit",
    roleType: "Craft Instruction",
    photo: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&w=600&q=80",
    experience: "13 Years Textile Skill Evaluation",
    email: "MHHDC Quality Cell • Imphal",
    responsibilities: "Terminal craft competency exams, practical warp/weft tension benchmarking, and NSQF assessment coordination.",
  },
];

export const ProjectTeamSection: React.FC = () => {
  const [filterRole, setFilterRole] = useState<string>("ALL");
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);

  const roles = ["ALL", "Leadership", "Admissions", "Craft Instruction", "DBT & Operations"];

  const filteredMembers = TEAM_MEMBERS.filter((m) => {
    if (filterRole === "ALL") return true;
    return m.roleType === filterRole;
  });

  return (
    <section id="project-team" className="scroll-mt-20 py-14 bg-[#FAF6EE] border-t border-[#D9C5A3]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 pb-6 border-b border-[#D9C5A3]">
          <div className="space-y-2">
            <Badge variant="success">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Program Operations &amp; Master Craft Team</span>
            </Badge>
            <h2 className="font-serif text-2xl sm:text-3xl text-[#3B3028] tracking-tight">
              MHHDC Admissions &amp; Training Team
            </h2>
            <p className="text-sm text-[#6E5D50] max-w-2xl">
              Meet the coordinators, master craft instructors, admissions controllers, and technical specialists managing training under Manipur Handloom &amp; Handicrafts Development Corporation Ltd.
            </p>
          </div>

          <div className="mt-4 md:mt-0">
            <span className="text-xs font-bold text-[#6E5D50] uppercase tracking-wider">
              {TEAM_MEMBERS.length} Key Program Personnel
            </span>
          </div>
        </div>

        {/* Role Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6">
          {roles.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setFilterRole(r)}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                filterRole === r
                  ? "bg-[#8B5E3C] text-[#F5EFE3] shadow-sm"
                  : "bg-white text-[#6E5D50] border border-[#D9C5A3] hover:bg-[#EDE3D2] hover:text-[#3B3028]"
              }`}
            >
              {r === "ALL" ? "All Team Members" : r}
            </button>
          ))}
        </div>

        {/* Team Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredMembers.map((member) => (
            <button
              key={member.id}
              type="button"
              onClick={() => setSelectedMember(member)}
              className="group text-left bg-white rounded-2xl p-5 border border-[#D9C5A3] hover:border-[#8B5E3C] hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer w-full"
            >
              <div className="w-full">
                <div className="relative mb-4">
                  <div className="w-24 h-24 mx-auto rounded-2xl overflow-hidden ring-4 ring-[#EDE3D2] group-hover:ring-[#8B5E3C]/40 transition-all shadow-sm bg-[#FAF6EE]">
                    <img
                      src={member.photo}
                      alt={member.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#3B3028] text-[#F5EFE3] shadow-sm border border-[#D9C5A3]/40 whitespace-nowrap">
                    {member.roleType}
                  </span>
                </div>

                <div className="text-center mt-3">
                  <h3 className="font-serif text-base font-bold text-[#3B3028] group-hover:text-[#8B5E3C] transition leading-snug">
                    {member.name}
                  </h3>
                  <p className="text-xs font-semibold text-[#8B5E3C] mt-1">{member.designation}</p>
                  <p className="text-[11px] text-[#6E5D50] mt-1 line-clamp-1">{member.division}</p>
                </div>

                <p className="text-xs text-[#6E5D50] mt-3 line-clamp-2 text-center leading-relaxed">
                  {member.responsibilities}
                </p>
              </div>

              <div className="w-full pt-3 mt-4 border-t border-[#E9DEC8] flex items-center justify-between text-xs">
                <span className="text-[11px] text-[#6E5D50] font-medium truncate pr-2">{member.experience}</span>
                <span className="text-[#8B5E3C] font-bold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform shrink-0">
                  <span>Profile</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Member Detail Modal */}
      <Modal
        isOpen={Boolean(selectedMember)}
        onClose={() => setSelectedMember(null)}
        size="lg"
        eyebrow={selectedMember?.roleType || "Program Personnel"}
        title={selectedMember?.name}
        subtitle={selectedMember?.designation}
        bodyClassName="p-6 space-y-4"
        footer={
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={() => setSelectedMember(null)}>
              Close Profile
            </Button>
          </div>
        }
      >
        {selectedMember && (
          <>
            <div className="flex items-center gap-4">
              <img
                src={selectedMember.photo}
                alt={selectedMember.name}
                className="w-20 h-20 rounded-2xl object-cover ring-2 ring-[#8B5E3C] shadow-sm shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-[#8B5E3C]">{selectedMember.designation}</p>
                <p className="text-xs text-[#6E5D50] mt-0.5">{selectedMember.division}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-[#3B3028] bg-[#FAF6EE] p-4 rounded-xl border border-[#D9C5A3]">
              <div>
                <span className="font-bold block mb-1">Key Responsibilities &amp; Domain:</span>
                <p className="leading-relaxed text-[#6E5D50]">{selectedMember.responsibilities}</p>
              </div>
              <div className="pt-2 border-t border-[#E9DEC8] flex items-center gap-2 text-[#6E5D50]">
                <Award className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                <span>Standing: {selectedMember.experience}</span>
              </div>
              <div className="flex items-center gap-2 text-[#6E5D50]">
                <Mail className="w-4 h-4 text-[#5C6B45] shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px] text-[#3B3028] font-semibold">
                  {selectedMember.email}
                </span>
              </div>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
};
