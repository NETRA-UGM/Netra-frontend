"use client";

import Image from "next/image";
import { useState } from "react";
import { FiX } from "react-icons/fi";
import type { ConfigurationField, ConfigurationIssue } from "@/lib/configuration-assistance";
import type { Subnet, Vpc } from "@/lib/dashboard";
import { useAiConfigurationAdvice } from "../configuration/useAiConfigurationAdvice";
import AiAdviceContent from "../configuration/AiAdviceContent";
import AiCorrectionButton from "../configuration/AiCorrectionButton";

const fieldLabels: Record<ConfigurationField, string> = { name: "Workload name", vpc: "VPC", subnet: "Subnet", gateway: "Internet Gateway" };

export default function ConfigurationAssistant({ issues, activeField, vpc, subnet, name, onClose, onSelect, onApply, disabled }: {
  issues: ConfigurationIssue[]; activeField: ConfigurationField | null; vpc?: Vpc; subnet?: Subnet;
  name: string; onClose: () => void; onSelect: (field: ConfigurationField) => void;
  onApply: (field: ConfigurationField, value: string, previousValue: string) => boolean; disabled: boolean;
}) {
  const [question, setQuestion] = useState<string | undefined>();
  const current = issues.filter((issue) => !activeField || issue.field === activeField);
  const field = activeField ? {
    id: `workload-${activeField}`, label: fieldLabels[activeField],
    value: activeField === "name" ? name : activeField === "vpc" ? vpc?.id ?? "" : activeField === "subnet" ? subnet?.id ?? "" : "Internet Gateway pada VPC yang dipilih",
    error: current.map((issue) => issue.message).join("\n"),
  } : undefined;
  const analysis = useAiConfigurationAdvice(field, { vpcId: vpc?.id, subnetId: subnet?.id, draft: { name, action: "launch", subnet_id: subnet?.id ?? "" } }, question);
  const help = [
    "Subnet mana yang cocok?",
    "Apa perbedaan public dan private subnet?",
    "Kenapa workload saya tidak bisa akses internet?",
  ];
  return <section id="configuration-assistant" className="ec2-card ec2-help" aria-labelledby="configuration-assistant-title">
    <div className="ec2-assistant-heading">
      <h2 id="configuration-assistant-title" tabIndex={-1}>AI Assistant <span className="ec2-beta">Beta</span></h2>
      <button type="button" className="icon-button" aria-label="Tutup bantuan konfigurasi" onClick={onClose}><FiX /></button>
    </div>
    <div className="ec2-help-body">
      <strong>Butuh bantuan membuat workload?</strong>
      <p>Tanyakan apa saja terkait konfigurasi EC2-lite, VPC, subnet, atau troubleshooting.</p>
      {activeField && <div className="ec2-assistant-context">Saran untuk <strong>{fieldLabels[activeField]}</strong></div>}
      <div className="ec2-assistant-findings">
        <AiAdviceContent advice={analysis.advice} loading={analysis.loading} error={analysis.error} onRefresh={analysis.reload} />
        <AiCorrectionButton advice={analysis.advice} disabled={disabled} value={field?.value ?? ""} onApply={activeField ? (value, previousValue) => onApply(activeField, value, previousValue) : undefined} onRequest={analysis.requestCorrection} />
      </div>
      {issues.some((issue) => issue.field !== activeField) && <div className="ec2-assistant-other">{[...new Set(issues.map((issue) => issue.field))].filter((field) => field !== activeField).map((field) => <button type="button" key={field} onClick={() => onSelect(field)}>Periksa {fieldLabels[field]}</button>)}</div>}
      {help.map((prompt) => <button type="button" key={prompt} aria-expanded={question === prompt} aria-controls="configuration-assistant" onClick={() => setQuestion(question === prompt ? undefined : prompt)}>
        <Image src="/ec2-lite/assistance/chat.svg" alt="" width={14} height={14} unoptimized /><span>{prompt}</span><Image src="/ec2-lite/assistance/arrow.svg" alt="" width={14} height={14} unoptimized />
      </button>)}
    </div>
  </section>;
}
