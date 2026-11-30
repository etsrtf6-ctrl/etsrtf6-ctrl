import React, { useState, useMemo, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Dna,
  Play,
  Copy,
  Check,
  ExternalLink,
  Terminal,
  Code2,
  Loader2,
  AlertCircle,
  Stethoscope,
  Atom,
  FlaskConical,
  Download,
  Globe,
  Lightbulb,
  ChevronDown,
  ChevronUp,
  History,
  Trash2,
  KeyRound,
  Sparkles,
  Brain,
  FileDown,
  ShieldAlert,
  ArrowUpLeft,
} from 'lucide-react';
import {
  predictAlphaGenomeVariant,
  predictAlphaFoldStructure,
  predictAlphaMissenseVariant,
  callAI,
  AlphaFoldPredictionResponse,
  AlphaMissenseResponse,
  ChatFileAttachment,
  WebSource,
  getSavedProviderModel,
  saveProviderModel,
  AIProviderKey,
} from '../services/aiService';
import { safeLocalStorageGet, safeLocalStorageSet } from '../lib/utils';
import {
  useChatFileUploads,
  ChatFileUploadButton,
  ChatAttachmentStrip,
  MessageAttachmentChips,
  buildDefaultAttachmentPrompt,
} from './ChatFileAttachments';
import { RichMediaPreview } from './RichMediaPreview';
import { ReadAloud } from './ReadAloud';

export type LabTab = 'medical' | 'alphagenome' | 'alphafold' | 'alphamissense';

interface AlphaGenomePanelProps {
  embedded?: boolean;
}

interface MedicalHistoryItem {
  id: string;
  prompt: string;
  answer: string;
  model: string;
  thinking?: string;
  sources?: WebSource[];
  attachments?: ChatFileAttachment[];
  timestamp: number;
}

const MEDICAL_HISTORY_KEY = 'midad_medical_lab_history_v1';

const TISSUE_PRESETS = [
  { id: 'UBERON:0001157', label: 'القولون المستعرض (UBERON:0001157)' },
  { id: 'UBERON:0000955', label: 'الدماغ (UBERON:0000955)' },
  { id: 'UBERON:0002107', label: 'الكبد (UBERON:0002107)' },
  { id: 'UBERON:0000178', label: 'الدم / الخلايا الدموية (UBERON:0000178)' },
  { id: 'CL:0001054', label: 'خلايا الدم وحيدة النواة CD14+ (CL:0001054)' },
];

const ALPHAGENOME_VARIANT_PRESETS = [
  { label: 'COL6A3 (chr2:219243701 C>T)', chr: 'chr2', pos: '219243701', ref: 'C', alt: 'T' },
  { label: 'BRAF V600E (chr7:140753336 A>T)', chr: 'chr7', pos: '140753336', ref: 'A', alt: 'T' },
  { label: 'TP53 R248Q (chr17:7674220 C>T)', chr: 'chr17', pos: '7674220', ref: 'C', alt: 'T' },
  { label: 'LDLR (chr19:11105588 G>A)', chr: 'chr19', pos: '11105588', ref: 'G', alt: 'A' },
];

const OUTPUT_OPTIONS = ['RNA_SEQ', 'ATAC_SEQ', 'DNase', 'CHIP_HISTONE', 'CAGE'];

const ALPHAFOLD_PRESETS = [
  { id: 'P00520', label: 'P00520 (ABL1)' },
  { id: 'P04637', label: 'P04637 (TP53)' },
  { id: 'P38398', label: 'P38398 (BRCA1)' },
  { id: 'P01308', label: 'P01308 (الأنسولين INS)' },
  { id: 'P15056', label: 'P15056 (BRAF)' },
];

const ALPHAMISSENSE_PRESETS = [
  { id: 'chr7:140753336:A>T', label: 'BRAF V600E (chr7:140753336:A>T)' },
  { id: 'rs113488022', label: 'dbSNP rs113488022 (BRAF)' },
  { id: 'rs11571833', label: 'dbSNP rs11571833 (BRCA2)' },
  { id: 'chr17:7674220:C>T', label: 'TP53 R248Q (chr17:7674220:C>T)' },
];

const MEDICAL_MODELS = [
  { id: 'google/medgemma-4b-it', name: 'MedGemma 4B (متعدد الوسائط - نصوص وصور طبية)', route: 'Hugging Face / Vertex AI' },
  { id: 'google/medgemma-1.5-4b-it', name: 'MedGemma 1.5 4B (الإصدار المحدّث)', route: 'Hugging Face / Vertex AI' },
  { id: 'google/medgemma-27b-text-it', name: 'MedGemma 27B Text (للفهم السريري العميق)', route: 'Hugging Face / Vertex AI' },
  { id: 'google/txgemma-9b-chat', name: 'TxGemma 9B Chat (اكتشاف الأدوية والعلاجات)', route: 'Hugging Face' },
  { id: 'google/txgemma-27b-chat', name: 'TxGemma 27B Chat (العلاجات المتقدمة)', route: 'Hugging Face' },
  { id: 'medlm-medium', name: 'MedLM Medium / Med-PaLM 2', route: 'Google Cloud Vertex AI' },
  { id: 'medlm-large', name: 'MedLM Large', route: 'Google Cloud Vertex AI' },
];

const MEDICAL_QUICK_PROMPTS = [
  {
    label: 'تحليل فحص دم شامل',
    prompt: 'قمت بإرفاق أو إدخال نتائج تحليل الدم (CBC ووظائف الكبد والكلى). فضلاً حلّل القيم المرجعية وحدد أي مؤشرات تستدعي المتابعة مع الطبيب.',
  },
  {
    label: 'التفاعلات الدوائية',
    prompt: 'ما التفاعلات الدوائية المحتملة والتحذيرات السريرية عند الجمع بين الميتفورمين (Metformin) ومضادات الالتهاب غير الستيرويدية؟',
  },
  {
    label: 'تقرير أشعة / صورة طبية',
    prompt: 'اشرح المصطلحات الواردة في تقرير الأشعة المرفق بأسلوب عربي مبسط ودقيق، وما الأسئلة التي ينبغي طرحها على الطبيب المختص؟',
  },
  {
    label: 'تفسير طفرة جينية',
    prompt: 'ما الدلالة السريرية لطفرة BRAF V600E وكيف يُستفاد منها في الطب الدقيق والعلاجات الموجّهة؟',
  },
];

const HAI_DEF_CATALOG = [
  {
    name: 'MedSigLIP',
    id: 'google/medsiglip-448',
    scope: 'ترميز الصور الطبية والنصوص (الأشعة، الجلدية، الأمراض، العيون)',
    samplePrompt: 'حلل الصورة الطبية المرفقة باستخدام معايير التصوير التشخيصي (أشعة / جلدية / شبكية) مع تلخيص الملاحظات السريرية المحتملة.',
  },
  {
    name: 'HeAR',
    id: 'google/hear',
    scope: 'تحليل الأصوات الصحية والتنفسية (السعال والتنفس)',
    samplePrompt: 'ما المعايير السريرية التي يقيّم بها الطبيب الأصوات التنفسية والسعال المزمن لتفريق الربو عن التهاب الشعب الهوائية؟',
  },
  {
    name: 'CXR Foundation',
    id: 'google/cxr-foundation',
    scope: 'تضمينات صور أشعة الصدر التشخيصية',
    samplePrompt: 'أرفقت صورة أو وصفاً لأشعة الصدر (CXR): ما الخطوات المنهجية لقراءة الحقول الرئوية والقلب والحجاب الحاجز؟',
  },
  {
    name: 'Derm Foundation',
    id: 'google/derm-foundation',
    scope: 'تحليل الصور الجلدية وتصنيف الآفات',
    samplePrompt: 'ما معايير الفحص السريري للآفات الجلدية (قاعدة ABCDE) ومتى يستلزم الأمر فحصاً جلدياً متخصصاً بالمنظار؟',
  },
  {
    name: 'Path Foundation',
    id: 'google/path-foundation',
    scope: 'علم الأمراض الرقمي وشرائح الأنسجة المرضية',
    samplePrompt: 'ساعدني على فهم مصطلحات تقرير خزعة الأنسجة المرضية (Histopathology) المرفق وما تعنيه الدرجات والتصنيفات فيه.',
  },
  {
    name: 'MedASR',
    id: 'google/medasr',
    scope: 'التعرف الصوتي على الإملاء الطبي',
    samplePrompt: 'رتّب الملاحظات السريرية التالية في صيغة تقرير SOAP طبي منظم (الشكوى، الفحص، التقييم، الخطة).',
  },
];

type AlphaGenomeVersion = 'alphagenome-2' | 'alphagenome-1' | 'alphagenome-atlas';

const isAlphaGenomeVersion = (val?: string | null): val is AlphaGenomeVersion => {
  return val === 'alphagenome-2' || val === 'alphagenome-1' || val === 'alphagenome-atlas';
};

function getPlddtBadge(score: number) {
  if (score >= 90) return { label: 'ثقة عالية جداً', bar: 'bg-sky-600', text: 'text-sky-700 dark:text-sky-300' };
  if (score >= 70) return { label: 'ثقة عالية', bar: 'bg-emerald-600', text: 'text-emerald-700 dark:text-emerald-300' };
  if (score >= 50) return { label: 'ثقة متوسطة', bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' };
  return { label: 'ثقة منخفضة', bar: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-300' };
}

function getAlphaMissenseBadge(score?: number | null, cls?: string | null) {
  const s = typeof score === 'number' ? score : null;
  const c = (cls || '').toLowerCase();
  if (c.includes('pathogenic') || (s !== null && s >= 0.564)) {
    return { label: 'ممرِض محتمل (Pathogenic)', bar: 'bg-rose-600', text: 'text-rose-700 dark:text-rose-300', box: 'border-rose-200 dark:border-rose-800/50 bg-rose-50/60 dark:bg-rose-950/20' };
  }
  if (c.includes('ambiguous') || (s !== null && s >= 0.34)) {
    return { label: 'غير حاسم (Ambiguous)', bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300', box: 'border-amber-200 dark:border-amber-800/50 bg-amber-50/60 dark:bg-amber-950/20' };
  }
  return { label: 'حميد غالباً (Benign)', bar: 'bg-emerald-600', text: 'text-emerald-700 dark:text-emerald-300', box: 'border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/60 dark:bg-emerald-950/20' };
}

export const AlphaGenomePanel: React.FC<AlphaGenomePanelProps> = ({ embedded = false }) => {
  const [activeTab, setActiveTab] = useState<LabTab>(() => {
    const saved = safeLocalStorageGet('alphagenome_lab_tab') as LabTab | null;
    if (saved === 'alphagenome' || saved === 'alphafold' || saved === 'alphamissense' || saved === 'medical') {
      return saved;
    }
    return 'medical';
  });

  // AlphaGenome State
  const [apiKey, setApiKey] = useState(() => safeLocalStorageGet('alphagenome_api_key') || '');
  const [showAgKeyPanel, setShowAgKeyPanel] = useState(false);
  const [chromosome, setChromosome] = useState('chr2');
  const [position, setPosition] = useState('219243701');
  const [refBase, setRefBase] = useState('C');
  const [altBase, setAltBase] = useState('T');
  const [customInterval, setCustomInterval] = useState('');
  const [tissue, setTissue] = useState('UBERON:0001157');
  const [selectedOutputs, setSelectedOutputs] = useState<string[]>(['RNA_SEQ']);
  const [modelVersion, setModelVersion] = useState<AlphaGenomeVersion>(() => {
    const savedAg = getSavedProviderModel('alphagenome', 'midad');
    if (isAlphaGenomeVersion(savedAg)) return savedAg;
    const savedMed = getSavedProviderModel('deepmind_med', 'midad');
    if (isAlphaGenomeVersion(savedMed)) return savedMed;
    return 'alphagenome-2';
  });
  const [codeTab, setCodeTab] = useState<'python' | 'rest'>('python');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedResult, setCopiedResult] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ endpointUsed: string; prediction: any; payload: any } | null>(null);

  // AlphaFold DB State
  const [uniprotInput, setUniprotInput] = useState(() => safeLocalStorageGet('alphafold_uniprot_id') || 'P00520');
  const [afLoading, setAfLoading] = useState(false);
  const [afError, setAfError] = useState<string | null>(null);
  const [afResult, setAfResult] = useState<AlphaFoldPredictionResponse | null>(null);

  // AlphaMissense VEP State
  const [amVariant, setAmVariant] = useState(() => safeLocalStorageGet('alphamissense_variant') || 'chr7:140753336:A>T');
  const [amLoading, setAmLoading] = useState(false);
  const [amError, setAmError] = useState<string | null>(null);
  const [amResult, setAmResult] = useState<AlphaMissenseResponse | null>(null);

  // Medical / Vertex / HF State
  const [medModel, setMedModel] = useState(() => {
    const saved = getSavedProviderModel('deepmind_med', 'midad');
    return MEDICAL_MODELS.some((m) => m.id === saved) ? saved : 'google/medgemma-4b-it';
  });
  const [medPrompt, setMedPrompt] = useState(
    'ما هي الأعراض الشائعة لالتهاب الرئة وما المؤشرات السريرية التي تستدعي التقييم الطبي العاجل؟'
  );
  const [hfKey, setHfKey] = useState(() => safeLocalStorageGet('hf_api_key') || '');
  const [vertexProject, setVertexProject] = useState(() => safeLocalStorageGet('vertex_project_id') || '');
  const [vertexLocation, setVertexLocation] = useState(() => safeLocalStorageGet('vertex_location') || 'us-central1');
  const [vertexToken, setVertexToken] = useState(() => safeLocalStorageGet('vertex_access_token') || '');
  const [showCloudCreds, setShowCloudCreds] = useState(false);
  const [enableWebSearch, setEnableWebSearch] = useState(true);
  const [enableDeepThinking, setEnableDeepThinking] = useState(true);
  const [disableAutoFallback, setDisableAutoFallback] = useState(() => {
    return safeLocalStorageGet('midad_disable_auto_fallback') === 'true';
  });
  const handleToggleAutoFallback = (val: boolean) => {
    setDisableAutoFallback(val);
    safeLocalStorageSet('midad_disable_auto_fallback', String(val));
  };
  const [medLoading, setMedLoading] = useState(false);
  const [medError, setMedError] = useState<string | null>(null);
  const [medAnswer, setMedAnswer] = useState<MedicalHistoryItem | null>(null);
  const [showMedHistory, setShowMedHistory] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [medHistory, setMedHistory] = useState<MedicalHistoryItem[]>(() => {
    try {
      const raw = safeLocalStorageGet(MEDICAL_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore invalid JSON
    }
    return [];
  });

  const {
    attachments,
    uploading,
    isUploading,
    defaultMode,
    setDefaultMode,
    uploadError,
    setUploadError,
    handleFilesSelected,
    toggleAttachmentMode,
    removeAttachment,
    clearAttachments,
  } = useChatFileUploads('read');

  useEffect(() => {
    safeLocalStorageSet('alphagenome_lab_tab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    try {
      safeLocalStorageSet(MEDICAL_HISTORY_KEY, JSON.stringify(medHistory.slice(0, 15)));
    } catch {
      // ignore quota errors
    }
  }, [medHistory]);

  useEffect(() => {
    const onProviderModelUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail as { provider?: AIProviderKey; model?: string } | undefined;
      if (!detail?.provider || !detail?.model) return;
      if (detail.provider === 'alphagenome' && isAlphaGenomeVersion(detail.model)) {
        setModelVersion(detail.model);
      } else if (detail.provider === 'deepmind_med') {
        if (isAlphaGenomeVersion(detail.model)) {
          setModelVersion(detail.model);
        }
        if (MEDICAL_MODELS.some((m) => m.id === detail.model)) {
          setMedModel(detail.model);
        }
      }
    };
    window.addEventListener('provider_model_updated', onProviderModelUpdated);
    return () => window.removeEventListener('provider_model_updated', onProviderModelUpdated);
  }, []);

  const computedInterval = useMemo(() => {
    if (customInterval.trim()) return customInterval.trim();
    const posNum = Math.max(1, parseInt(position, 10) || 219243701);
    const halfMb = 524288;
    const start = Math.max(0, posNum - halfMb);
    const end = start + 1048576;
    return `${chromosome || 'chr2'}:${start}-${end}`;
  }, [chromosome, position, customInterval]);

  const variantString = `${chromosome || 'chr2'}:${position || '219243701'}:${refBase || 'C'}>${altBase || 'T'}`;

  const toggleOutput = (opt: string) => {
    setSelectedOutputs((prev) =>
      prev.includes(opt)
        ? prev.length > 1
          ? prev.filter((item) => item !== opt)
          : prev
        : [...prev, opt]
    );
  };

  const handleApiKeyChange = (val: string) => {
    setApiKey(val);
    safeLocalStorageSet('alphagenome_api_key', val.trim());
  };

  const handleRunPrediction = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await predictAlphaGenomeVariant({
        apiKey: apiKey.trim() || undefined,
        interval: computedInterval,
        variant: variantString,
        tissues: [tissue.trim() || 'UBERON:0001157'],
        outputs: selectedOutputs,
        model: modelVersion,
      });
      setResult(response);
    } catch (err: any) {
      setError(err?.message || 'فشل الاتصال بواجهة AlphaGenome API');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunAlphaFold = async (targetId?: string) => {
    const query = (targetId || uniprotInput).trim();
    if (!query || afLoading) return;
    setUniprotInput(query);
    safeLocalStorageSet('alphafold_uniprot_id', query);
    setAfLoading(true);
    setAfError(null);
    setAfResult(null);
    try {
      const res = await predictAlphaFoldStructure(query);
      setAfResult(res);
    } catch (err: any) {
      setAfError(err?.message || 'تعذر جلب بنية البروتين من AlphaFold DB');
    } finally {
      setAfLoading(false);
    }
  };

  const handleRunAlphaMissense = async (targetVar?: string) => {
    const query = (targetVar || amVariant).trim();
    if (!query || amLoading) return;
    setAmVariant(query);
    safeLocalStorageSet('alphamissense_variant', query);
    setAmLoading(true);
    setAmError(null);
    setAmResult(null);
    try {
      const res = await predictAlphaMissenseVariant(query);
      setAmResult(res);
    } catch (err: any) {
      setAmError(err?.message || 'تعذر الاستعلام من Ensembl VEP + AlphaMissense');
    } finally {
      setAmLoading(false);
    }
  };

  const handleRunMedicalModel = async (overridePrompt?: string) => {
    const effectivePrompt = (overridePrompt ?? medPrompt).trim() || (attachments.length > 0 ? buildDefaultAttachmentPrompt(attachments) : '');
    if (!effectivePrompt || medLoading || isUploading) return;
    if (overridePrompt) setMedPrompt(overridePrompt);
    const currentAttachments = [...attachments];
    setMedLoading(true);
    setMedError(null);
    setMedAnswer(null);
    try {
      const res = await callAI(
        'deepmind_med',
        [
          {
            role: 'user',
            content: effectivePrompt,
            attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
          },
        ],
        medModel,
        {
          enableWebSearch,
          enableDeepThinking,
          disableAutoFallback,
        }
      );
      const item: MedicalHistoryItem = {
        id: `med-${Date.now()}`,
        prompt: effectivePrompt,
        answer: res.content,
        model: res.model,
        thinking: res.thinking,
        sources: res.sources,
        attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
        timestamp: Date.now(),
      };
      setMedAnswer(item);
      setMedHistory((prev) => [item, ...prev].slice(0, 15));
      if (currentAttachments.length > 0) {
        clearAttachments();
      }
    } catch (err: any) {
      setMedError(err?.message || 'تعذر تنفيذ الاستعلام الطبي');
    } finally {
      setMedLoading(false);
    }
  };

  const pythonSnippet = useMemo(() => {
    if (activeTab === 'alphafold') {
      return `import requests

uniprot_id = "${uniprotInput.trim() || 'P00520'}"
api_url = f"https://alphafold.ebi.ac.uk/api/prediction/{uniprot_id}"
response = requests.get(api_url, headers={"Accept": "application/json"})
prediction_data = response.json()
print("Model:", prediction_data[0]["entryId"], "pLDDT:", prediction_data[0]["globalMetricValue"])`;
    }
    if (activeTab === 'alphamissense') {
      return `import requests

variant = "${amVariant.trim() || 'rs113488022'}"
# استخدام Ensembl VEP REST API مع معامل AlphaMissense=1
url = "https://rest.ensembl.org/vep/human/region/7:140753336-140753336:1/T?AlphaMissense=1"
r = requests.get(url, headers={"Content-Type": "application/json", "Accept": "application/json"})
data = r.json()
print(data[0]["transcript_consequences"][0].get("alphamissense"))`;
    }
    if (activeTab === 'medical') {
      if (medModel.startsWith('medlm')) {
        return `# Google Cloud Vertex AI — MedLM / Med-PaLM 2
# Endpoint: POST https://${vertexLocation}-aiplatform.googleapis.com/v1/projects/${vertexProject || 'YOUR_PROJECT_ID'}/locations/${vertexLocation}/publishers/google/models/${medModel}:predict
import vertexai
from vertexai.language_models import TextGenerationModel

vertexai.init(project="${vertexProject || 'YOUR_PROJECT_ID'}", location="${vertexLocation}")
model = TextGenerationModel.from_pretrained("${medModel}")
response = model.predict("""${medPrompt.slice(0, 80)}""")
print(response.text)`;
      }
      return `# Google MedGemma / TxGemma عبر Hugging Face (transformers >= 4.50.0)
from transformers import AutoTokenizer, AutoModelForCausalLM

model_id = "${medModel}"
tokenizer = AutoTokenizer.from_pretrained(model_id)
model = AutoModelForCausalLM.from_pretrained(model_id, device_map="auto")

# أو عبر Vertex AI SDK:
# from vertexai.generative_models import GenerativeModel
# model = GenerativeModel("medgemma")`;
    }
    return `import os
from alphagenome.data import genome
${modelVersion === 'alphagenome-2' ? 'from alphagenome.models.v2 import dna_client' : 'from alphagenome.models import dna_client'}

api_key = os.environ.get("ALPHAGENOME_API_KEY")
dna_model = dna_client.create(api_key)

variant = genome.Variant(
    chromosome='${chromosome}',
    position=${parseInt(position, 10) || 219243701},
    reference_bases='${refBase}',
    alternate_bases='${altBase}',
)
interval = variant.reference_interval.resize(dna_client.SEQUENCE_LENGTH_1MB)

output = dna_model.predict_variant(
    interval=interval,
    variant=variant,
    requested_outputs=[${selectedOutputs.map((o) => `dna_client.OutputType.${o.toUpperCase() === 'EXPRESSION' ? 'RNA_SEQ' : o.toUpperCase()}`).join(', ')}],
    condition='${tissue}',
)
print(output)`;
  }, [activeTab, uniprotInput, amVariant, medModel, medPrompt, vertexLocation, vertexProject, modelVersion, chromosome, position, refBase, altBase, selectedOutputs, tissue]);

  const restSnippet = useMemo(() => {
    if (activeTab === 'alphafold') {
      return `curl -s "https://alphafold.ebi.ac.uk/api/prediction/${uniprotInput.trim() || 'P00520'}" \\
  -H "Accept: application/json" | jq '.[0] | {entryId, globalMetricValue, pdbUrl}'`;
    }
    if (activeTab === 'alphamissense') {
      return `curl -s "https://rest.ensembl.org/vep/human/region/7:140753336-140753336:1/T?AlphaMissense=1" \\
  -H "Accept: application/json" | jq '.[0].transcript_consequences[0].alphamissense'`;
    }
    if (activeTab === 'medical') {
      return `curl -X POST \\
  "https://${vertexLocation}-aiplatform.googleapis.com/v1/projects/${vertexProject || '{PROJECT_ID}'}/locations/${vertexLocation}/publishers/google/models/${medModel.replace(/^google\//, '')}:${medModel.startsWith('medlm') ? 'predict' : 'generateContent'}" \\
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \\
  -H "Content-Type: application/json" \\
  -d '{"instances": [{"prompt": "${medPrompt.slice(0, 60)}"}]}'`;
    }
    const apiOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://ais-pre-dku4ddxeorkn5fkujnbkqg-488364825518.europe-west2.run.app';
    return `# عنوان خادم AlphaGenome gRPC الرسمي: dns:///gdmscience.googleapis.com:443
curl -X POST ${apiOrigin}/api/alphagenome/predict_variant \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(
    {
      apiKey: '${ALPHAGENOME_API_KEY}',
      interval: computedInterval,
      variant: variantString,
      tissues: [tissue],
      outputs: selectedOutputs,
      model: modelVersion,
    },
    null,
    2
  )}'`;
  }, [activeTab, uniprotInput, medModel, medPrompt, vertexLocation, vertexProject, computedInterval, variantString, tissue, selectedOutputs, modelVersion]);

  const copySnippet = () => {
    navigator.clipboard.writeText(codeTab === 'python' ? pythonSnippet : restSnippet);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const copyTextPayload = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedResult(true);
    setTimeout(() => setCopiedResult(false), 2000);
  };

  const downloadJsonReport = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const downloadMarkdownReport = (filename: string, text: string) => {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const jumpToMedicalConsult = (promptText: string) => {
    setActiveTab('medical');
    setMedPrompt(promptText);
    handleRunMedicalModel(promptText);
  };

  const tabItems: { id: LabTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: 'medical', label: 'الاستشارة الطبية', icon: Stethoscope },
    { id: 'alphagenome', label: 'AlphaGenome', icon: Dna },
    { id: 'alphafold', label: 'AlphaFold DB', icon: Atom },
    { id: 'alphamissense', label: 'AlphaMissense', icon: FlaskConical },
  ];

  return (
    <div
      className={`flex-1 overflow-y-auto custom-scrollbar bg-[#fdf8ee]/75 dark:bg-[#0e0c0a] text-amber-950 dark:text-amber-50 ${
        embedded ? 'p-2.5 sm:p-4' : 'p-3 sm:p-5'
      }`}
      dir="rtl"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Platform-Harmonized Header & Segmented Navigation */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 dark:border-amber-800/45 bg-gradient-to-l from-[#fbf5e6] via-[#fffdf8] to-[#f4f9f5] dark:from-[#181411] dark:via-[#151210] dark:to-[#101814] p-3.5 sm:p-4 shadow-xs">
          <div className="islamic-pattern absolute inset-0 opacity-50 pointer-events-none" />
          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-amber-600 via-amber-700 to-emerald-700 flex items-center justify-center text-white shadow-sm shrink-0">
                <Stethoscope size={19} className="relative z-10" />
                <svg viewBox="0 0 40 40" className="absolute inset-0 w-full h-full text-white/25 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <rect x="8" y="8" width="24" height="24" rx="2" />
                  <rect x="8" y="8" width="24" height="24" rx="2" transform="rotate(45 20 20)" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold font-kufi text-amber-950 dark:text-amber-50 truncate">
                    المختبر الطبي والجيني المتكامل
                  </h2>
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    منظومة مداد الرحمن للعلوم الحيوية
                  </span>
                </div>
                <p className="text-[11px] text-amber-800/75 dark:text-amber-200/70 truncate mt-0.5">
                  MedGemma · TxGemma · MedLM · AlphaGenome gRPC · AlphaFold DB · AlphaMissense VEP
                </p>
              </div>
            </div>

            {/* Segmented Lab Tabs */}
            <div className="flex items-center gap-1 p-1 bg-amber-100/70 dark:bg-black/40 rounded-xl border border-amber-200/70 dark:border-amber-800/35 overflow-x-auto hide-scrollbar shrink-0">
              {tabItems.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                      active
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-amber-900/80 dark:text-amber-200/80 hover:bg-white/70 dark:hover:bg-white/10 hover:text-amber-950 dark:hover:text-white'
                    }`}
                  >
                    <Icon size={14} />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Primary Clinical / Genomic Workspace */}
          <div className="lg:col-span-6 space-y-3.5 bg-[#fffdf8] dark:bg-[#171412] p-4 sm:p-5 rounded-2xl border border-amber-200/75 dark:border-amber-800/40 shadow-xs">
            {/* TAB 1: MEDICAL CONSULTATION */}
            {activeTab === 'medical' && (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold font-kufi text-amber-950 dark:text-amber-100 flex items-center gap-2">
                    <Stethoscope size={16} className="text-emerald-600 dark:text-emerald-400" />
                    الاستشارة الطبية وتحليل الملفات السريرية
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowMedHistory((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                        showMedHistory
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-amber-50/80 dark:bg-[#24201c] text-amber-900 dark:text-amber-200 border-amber-200/70 dark:border-amber-800/50 hover:bg-amber-100/80'
                      }`}
                    >
                      <History size={12} />
                      <span>السجل ({medHistory.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCloudCreds((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                        showCloudCreds
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-amber-50/80 dark:bg-[#24201c] text-amber-900 dark:text-amber-200 border-amber-200/70 dark:border-amber-800/50 hover:bg-amber-100/80'
                      }`}
                      title="إعدادات مفاتيح Hugging Face و Vertex AI الاختيارية"
                    >
                      <KeyRound size={12} />
                      <span className="hidden sm:inline">الربط السحابي</span>
                      {showCloudCreds ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                  </div>
                </div>

                {/* History Drawer */}
                {showMedHistory && (
                  <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-[#1e1a17] border border-amber-200/70 dark:border-amber-800/40 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200">
                      <span>الاستشارات الطبية السابقة</span>
                      {medHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMedHistory([])}
                          className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
                        >
                          <Trash2 size={12} />
                          مسح السجل
                        </button>
                      )}
                    </div>
                    {medHistory.length === 0 ? (
                      <div className="text-[11px] text-amber-800/65 dark:text-amber-200/60 py-2 text-center">
                        لا توجد استشارات محفوظة بعد
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar">
                        {medHistory.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setMedPrompt(item.prompt);
                              setMedAnswer(item);
                              setShowMedHistory(false);
                            }}
                            className="w-full text-right p-2 rounded-lg bg-white dark:bg-[#151210] border border-amber-200/60 dark:border-amber-800/35 hover:border-amber-400 transition-colors flex items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-amber-950 dark:text-amber-100 line-clamp-1 flex-1">
                              {item.prompt}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-amber-700/75 dark:text-amber-300/75 shrink-0">
                              {new Date(item.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Model Selector */}
                <div>
                  <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">
                    النموذج الطبي المتخصص
                  </label>
                  <select
                    value={medModel}
                    onChange={(e) => {
                      const nextMed = e.target.value;
                      setMedModel(nextMed);
                      saveProviderModel('deepmind_med', nextMed, 'midad');
                    }}
                    className="w-full p-2.5 rounded-xl bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-medium text-amber-950 dark:text-amber-50 outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500"
                  >
                    {MEDICAL_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-white dark:bg-[#1c1917]">
                        {m.name} ({m.route})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Collapsible Cloud Credentials */}
                {showCloudCreds && (
                  <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-[#1e1a17] border border-amber-200/70 dark:border-amber-800/40 space-y-2.5">
                    <div className="text-[11px] text-amber-800/80 dark:text-amber-200/80">
                      مفاتيح اختيارية للاتصال المباشر بنماذج السحابة؛ بدونها يُوجَّه الاستعلام تلقائياً عبر خادم المنصة الآمن.
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 block mb-1">
                          Hugging Face Token (لـ MedGemma/TxGemma)
                        </label>
                        <input
                          type="password"
                          value={hfKey}
                          onChange={(e) => {
                            setHfKey(e.target.value);
                            safeLocalStorageSet('hf_api_key', e.target.value.trim());
                          }}
                          placeholder="hf_..."
                          className="w-full p-2 rounded-lg bg-white dark:bg-[#14110f] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none"
                          dir="ltr"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 block mb-1">
                          Vertex AI Project ID (لـ MedLM)
                        </label>
                        <input
                          type="text"
                          value={vertexProject}
                          onChange={(e) => {
                            setVertexProject(e.target.value);
                            safeLocalStorageSet('vertex_project_id', e.target.value.trim());
                          }}
                          placeholder="my-gcp-project"
                          className="w-full p-2 rounded-lg bg-white dark:bg-[#14110f] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none"
                          dir="ltr"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 block mb-1">
                          Vertex OAuth2 Access Token
                        </label>
                        <input
                          type="password"
                          value={vertexToken}
                          onChange={(e) => {
                            setVertexToken(e.target.value);
                            safeLocalStorageSet('vertex_access_token', e.target.value.trim());
                          }}
                          placeholder="ya29...."
                          className="w-full p-2 rounded-lg bg-white dark:bg-[#14110f] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none"
                          dir="ltr"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 block mb-1">
                          المنطقة
                        </label>
                        <input
                          type="text"
                          value={vertexLocation}
                          onChange={(e) => {
                            setVertexLocation(e.target.value);
                            safeLocalStorageSet('vertex_location', e.target.value.trim());
                          }}
                          className="w-full p-2 rounded-lg bg-white dark:bg-[#14110f] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none"
                          dir="ltr"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Quick Clinical Prompt Controls */}
                <div className="flex flex-wrap gap-1.5">
                  {MEDICAL_QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      onClick={() => setMedPrompt(qp.prompt)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50/80 dark:bg-[#24201c] hover:bg-amber-100 dark:hover:bg-amber-900/35 text-amber-900 dark:text-amber-200 border border-amber-200/75 dark:border-amber-800/45 transition-colors flex items-center gap-1"
                    >
                      <Sparkles size={11} className="text-amber-600 dark:text-amber-400" />
                      {qp.label}
                    </button>
                  ))}
                </div>

                {/* Clinical Prompt Composer with Unlimited File Upload & Read/Edit */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFiles(true);
                  }}
                  onDragLeave={() => setIsDraggingFiles(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFiles(false);
                    if (e.dataTransfer?.files?.length) {
                      handleFilesSelected(e.dataTransfer.files);
                    }
                  }}
                  className={`rounded-2xl border transition-all bg-amber-50/40 dark:bg-[#1f1b18] overflow-hidden ${
                    isDraggingFiles
                      ? 'border-amber-500 ring-2 ring-amber-500/30 bg-amber-100/40'
                      : 'border-amber-200/85 dark:border-amber-800/50 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/20'
                  }`}
                >
                  <ChatAttachmentStrip
                    attachments={attachments}
                    uploading={uploading}
                    defaultMode={defaultMode}
                    onChangeDefaultMode={setDefaultMode}
                    onToggleAttachmentMode={toggleAttachmentMode}
                    onRemoveAttachment={removeAttachment}
                    uploadError={uploadError}
                    onClearError={() => setUploadError(null)}
                  />

                  <textarea
                    rows={3}
                    value={medPrompt}
                    onChange={(e) => setMedPrompt(e.target.value)}
                    placeholder="اكتب استشارتك الطبية أو الدوائية، أو اسحب أي ملف (تحاليل PDF، أشعة، تقارير، CSV، FASTA) هنا..."
                    className="w-full p-3 bg-transparent text-xs sm:text-[13px] text-amber-950 dark:text-amber-50 placeholder:text-amber-800/45 dark:placeholder:text-amber-200/40 outline-none resize-none leading-relaxed"
                  />

                  {/* Bottom Composer Controls Bar */}
                  <div className="px-2.5 py-2 border-t border-amber-200/55 dark:border-amber-800/35 bg-amber-50/70 dark:bg-[#191512] flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <ChatFileUploadButton
                        onFilesSelected={(files) => handleFilesSelected(files)}
                        isUploading={isUploading}
                        disabled={medLoading}
                        label="إرفاق ملف"
                      />
                      <button
                        type="button"
                        onClick={() => setEnableWebSearch((v) => !v)}
                        className={`h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          enableWebSearch
                            ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/40'
                            : 'bg-white/70 dark:bg-[#24201c] text-amber-800/70 dark:text-amber-200/60 border-amber-200/60 dark:border-amber-800/40'
                        }`}
                        title="بحث الويب العلمي المباشر"
                      >
                        <Globe size={12} />
                        <span>بحث علمي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEnableDeepThinking((v) => !v)}
                        className={`h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          enableDeepThinking
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                            : 'bg-white/70 dark:bg-[#24201c] text-amber-800/70 dark:text-amber-200/60 border-amber-200/60 dark:border-amber-800/40'
                        }`}
                        title="التفكير السريري العميق"
                      >
                        <Lightbulb size={12} />
                        <span>تفكير عميق</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAutoFallback(!disableAutoFallback)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          disableAutoFallback
                            ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                            : 'bg-white/70 dark:bg-[#24201c] text-amber-800/70 dark:text-amber-200/60 border-amber-200/60 dark:border-amber-800/40'
                        }`}
                        title="إيقاف التراجع والتوليف التلقائي: التزام صارم بالنموذج المختار دون تراجع أو توليف"
                      >
                        <ShieldAlert size={12} />
                        <span>{disableAutoFallback ? 'الالتزام التام بالنموذج (بدون تراجع)' : 'توليف وتراجع تلقائي'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRunMedicalModel()}
                      disabled={medLoading || isUploading}
                      className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all disabled:opacity-60"
                    >
                      {medLoading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                      <span>{medLoading ? 'جاري التحليل الطبي...' : 'تشغيل الاستشارة'}</span>
                    </button>
                  </div>
                </div>

                {medError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{medError}</span>
                  </div>
                )}

                {medAnswer && (
                  <div className="p-4 rounded-2xl bg-[#fbf6ea]/85 dark:bg-[#12100e] border border-amber-300/60 dark:border-amber-800/45 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-amber-200/60 dark:border-amber-800/35 pb-2 flex-wrap">
                      <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
                        {medAnswer.model}
                      </span>
                      <div className="flex items-center gap-1">
                        <ReadAloud
                          text={medAnswer.answer}
                          iconSize={13}
                          buttonClassName="p-1.5 rounded-lg hover:bg-amber-200/60 dark:hover:bg-amber-800/50 text-amber-800 dark:text-amber-200 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => copyTextPayload(medAnswer.answer)}
                          className="p-1.5 rounded-lg hover:bg-amber-200/60 dark:hover:bg-amber-800/50 text-amber-800 dark:text-amber-200 transition-colors"
                          title="نسخ التقرير الطبي"
                        >
                          {copiedResult ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadMarkdownReport(`midad-medical-${Date.now()}.md`, medAnswer.answer)}
                          className="p-1.5 rounded-lg hover:bg-amber-200/60 dark:hover:bg-amber-800/50 text-amber-800 dark:text-amber-200 transition-colors"
                          title="حفظ التقرير كملف Markdown"
                        >
                          <FileDown size={13} />
                        </button>
                      </div>
                    </div>

                    {medAnswer.attachments && medAnswer.attachments.length > 0 && (
                      <MessageAttachmentChips attachments={medAnswer.attachments} />
                    )}

                    {medAnswer.thinking && (
                      <details className="rounded-xl bg-amber-100/50 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-800/35 p-2.5 text-[11px]">
                        <summary className="cursor-pointer font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <Brain size={13} className="text-amber-600 dark:text-amber-400" />
                          <span>مسار الاستدلال السريري العميق</span>
                        </summary>
                        <div className="mt-2 pt-2 border-t border-amber-200/50 dark:border-amber-800/30 text-amber-900/80 dark:text-amber-100/80 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto custom-scrollbar">
                          {medAnswer.thinking}
                        </div>
                      </details>
                    )}

                    <div className="prose prose-sm dark:prose-invert max-w-none text-xs sm:text-[13px] text-amber-950 dark:text-amber-50 leading-relaxed max-h-96 overflow-y-auto custom-scrollbar">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{medAnswer.answer}</ReactMarkdown>
                    </div>

                    <RichMediaPreview content={medAnswer.answer} variant="midad" />

                    {medAnswer.sources && medAnswer.sources.length > 0 && (
                      <div className="pt-2 border-t border-amber-200/50 dark:border-amber-800/35 space-y-1">
                        <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200">المراجع العلمية المرتبطة:</div>
                        <div className="flex flex-wrap gap-1.5">
                          {medAnswer.sources.slice(0, 5).map((src, idx) => (
                            <a
                              key={idx}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#1c1917] border border-amber-200/70 dark:border-amber-800/45 text-[11px] text-emerald-800 dark:text-emerald-300 hover:border-emerald-500 transition-colors max-w-[240px]"
                            >
                              <ExternalLink size={11} className="shrink-0" />
                              <span className="truncate">{src.title || src.url}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-2 pt-2 border-t border-amber-200/50 dark:border-amber-800/35 text-[11px] text-amber-800/75 dark:text-amber-200/70">
                      <ShieldAlert size={14} className="shrink-0 text-amber-600 mt-0.5" />
                      <span>تنبيه علمي: هذه المعلومات للاستنارة البحثية ولا تغني عن الفحص والتشخيص الطبي المباشر لدى الطبيب المختص.</span>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: ALPHAGENOME */}
            {activeTab === 'alphagenome' && (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold font-kufi text-amber-950 dark:text-amber-100 flex items-center gap-2">
                    <Terminal size={16} className="text-emerald-600 dark:text-emerald-400" />
                    توقع التعبير الجيني (AlphaGenome gRPC)
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAgKeyPanel((v) => !v)}
                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-50 dark:bg-[#24201c] border border-amber-200/70 dark:border-amber-800/45 text-amber-900 dark:text-amber-200 flex items-center gap-1"
                    >
                      <KeyRound size={11} />
                      <span>مفتاح API</span>
                    </button>
                    <a
                      href="https://deepmind.google.com/science/alphagenome"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 whitespace-nowrap"
                    >
                      <ExternalLink size={12} />
                      <span>الوثائق</span>
                    </a>
                  </div>
                </div>

                {showAgKeyPanel && (
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-[#1e1a17] border border-amber-200/70 dark:border-amber-800/40">
                    <label className="text-[11px] font-bold text-amber-900 dark:text-amber-200 block mb-1">
                      مفتاح AlphaGenome API (ALPHAGENOME_API_KEY)
                    </label>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => handleApiKeyChange(e.target.value)}
                      placeholder="مضبوط على الخادم — أو أدخل مفتاحاً خاصاً هنا..."
                      className="w-full p-2 rounded-lg bg-white dark:bg-[#14110f] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono text-amber-950 dark:text-amber-50 outline-none focus:ring-2 focus:ring-amber-500/25"
                      dir="ltr"
                    />
                  </div>
                )}

                {/* Quick Genomic Variant Presets */}
                <div className="flex flex-wrap gap-1.5">
                  {ALPHAGENOME_VARIANT_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setChromosome(preset.chr);
                        setPosition(preset.pos);
                        setRefBase(preset.ref);
                        setAltBase(preset.alt);
                        setCustomInterval('');
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-amber-50/80 dark:bg-[#24201c] hover:bg-amber-100 dark:hover:bg-amber-900/35 text-amber-900 dark:text-amber-200 border border-amber-200/75 dark:border-amber-800/45 transition-colors"
                      dir="ltr"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">الكروموسوم</label>
                    <input
                      type="text"
                      value={chromosome}
                      onChange={(e) => setChromosome(e.target.value)}
                      className="w-full p-2 rounded-lg bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none focus:border-amber-500"
                      dir="ltr"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">الموضع (1-based)</label>
                    <input
                      type="number"
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                      className="w-full p-2 rounded-lg bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono tabular-nums outline-none focus:border-amber-500"
                      dir="ltr"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">Ref</label>
                      <input
                        type="text"
                        value={refBase}
                        onChange={(e) => setRefBase(e.target.value.toUpperCase())}
                        className="w-full p-2 rounded-lg bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono text-center outline-none focus:border-amber-500"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">Alt</label>
                      <input
                        type="text"
                        value={altBase}
                        onChange={(e) => setAltBase(e.target.value.toUpperCase())}
                        className="w-full p-2 rounded-lg bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono text-center outline-none focus:border-amber-500"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">
                    النطاق الجينومي (1MB قياسي)
                  </label>
                  <input
                    type="text"
                    value={customInterval}
                    onChange={(e) => setCustomInterval(e.target.value)}
                    placeholder={computedInterval}
                    className="w-full p-2 rounded-lg bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none focus:border-amber-500"
                    dir="ltr"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">النسيج / الخلية</label>
                    <select
                      value={tissue}
                      onChange={(e) => setTissue(e.target.value)}
                      className="w-full p-2 rounded-lg bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs outline-none focus:border-amber-500"
                    >
                      {TISSUE_PRESETS.map((t) => (
                        <option key={t.id} value={t.id} className="bg-white dark:bg-[#1c1917]">
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1">إصدار النموذج</label>
                    <select
                      value={modelVersion}
                      onChange={(e) => {
                        const nextVal = e.target.value as AlphaGenomeVersion;
                        setModelVersion(nextVal);
                        saveProviderModel('alphagenome', nextVal, 'midad');
                      }}
                      className="w-full p-2 rounded-lg bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none focus:border-amber-500"
                      dir="ltr"
                    >
                      <option value="alphagenome-2" className="bg-white dark:bg-[#1c1917]">alphagenome-2</option>
                      <option value="alphagenome-1" className="bg-white dark:bg-[#1c1917]">alphagenome-1</option>
                      <option value="alphagenome-atlas" className="bg-white dark:bg-[#1c1917]">alphagenome-atlas</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-amber-900/80 dark:text-amber-200 block mb-1.5">المسارات الجينية المطلوبة</label>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTPUT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleOutput(opt)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors ${
                          selectedOutputs.includes(opt)
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                            : 'bg-amber-50/60 dark:bg-[#1f1b18] text-amber-900 dark:text-amber-200 border-amber-200/80 dark:border-amber-800/45 hover:border-emerald-500/50'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRunPrediction}
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-xs disabled:opacity-60"
                >
                  {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                  {isLoading ? 'جاري التنفيذ عبر gRPC...' : 'تشغيل توقع AlphaGenome'}
                </button>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {result && (
                  <div className="p-3.5 rounded-xl bg-[#fbf6ea] dark:bg-[#12100e] border border-emerald-300/70 dark:border-emerald-800/45 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 truncate" dir="ltr">
                        {result.endpointUsed}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyTextPayload(JSON.stringify(result.prediction, null, 2))}
                          className="p-1.5 rounded-lg hover:bg-amber-200/60 dark:hover:bg-white/10 text-amber-900 dark:text-amber-200"
                          title="نسخ JSON"
                        >
                          {copiedResult ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadJsonReport(`alphagenome-${variantString.replace(/[:>]/g, '_')}.json`, result)}
                          className="p-1.5 rounded-lg hover:bg-amber-200/60 dark:hover:bg-white/10 text-amber-900 dark:text-amber-200"
                          title="تنزيل تقرير JSON"
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    </div>
                    <pre dir="ltr" className="text-[11px] font-mono bg-[#181411] text-emerald-300 p-3 rounded-xl overflow-x-auto max-h-60 border border-amber-800/30">
                      {JSON.stringify(result.prediction, null, 2)}
                    </pre>
                    <button
                      type="button"
                      onClick={() =>
                        jumpToMedicalConsult(
                          `فسّر لي النتائج الجينية للمتغير ${variantString} ضمن النطاق ${computedInterval} في النسيج ${tissue}:\n${JSON.stringify(result.prediction).slice(0, 1800)}`
                        )
                      }
                      className="w-full py-2 px-3 rounded-xl bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Stethoscope size={14} />
                      <span>تفسير النتيجة سريرياً عبر MedGemma</span>
                      <ArrowUpLeft size={13} />
                    </button>
                  </div>
                )}
              </>
            )}

            {/* TAB 3: ALPHAFOLD DB */}
            {activeTab === 'alphafold' && (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold font-kufi text-amber-950 dark:text-amber-100 flex items-center gap-2">
                    <Atom size={16} className="text-amber-600 dark:text-amber-400" />
                    AlphaFold DB — بنية البروتين ثلاثية الأبعاد
                  </h3>
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold">مجاني · وصول مباشر</span>
                </div>

                <p className="text-xs text-amber-800/80 dark:text-amber-200/75 leading-relaxed">
                  يستعلم مباشرة من قاعدة بيانات EMBL-EBI AlphaFold DB باستخدام معرف UniProt (مثل <code dir="ltr" className="font-mono font-bold">P00520</code>) أو رمز الجين البشري (مثل <code dir="ltr" className="font-mono font-bold">TP53</code>).
                </p>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={uniprotInput}
                    onChange={(e) => {
                      setUniprotInput(e.target.value);
                      safeLocalStorageSet('alphafold_uniprot_id', e.target.value);
                    }}
                    placeholder="أدخل معرف UniProt أو اسم الجين (P00520, TP53)..."
                    className="flex-1 p-2.5 rounded-xl bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none focus:border-amber-500"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => handleRunAlphaFold()}
                    disabled={afLoading}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 shadow-xs"
                  >
                    {afLoading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                    جلب البنية
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ALPHAFOLD_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleRunAlphaFold(p.id)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-amber-50/80 dark:bg-[#24201c] hover:bg-amber-100 dark:hover:bg-amber-900/35 text-amber-900 dark:text-amber-200 border border-amber-200/75 dark:border-amber-800/45 transition-colors"
                      dir="ltr"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {afError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{afError}</span>
                  </div>
                )}

                {afResult && (
                  <div className="space-y-3.5 p-4 rounded-xl bg-[#fbf6ea] dark:bg-[#12100e] border border-amber-200/80 dark:border-amber-800/45">
                    <div className="grid grid-cols-3 gap-3 border-b border-amber-200/60 dark:border-amber-800/30 pb-3">
                      <div>
                        <div className="text-[11px] text-amber-800/70 dark:text-amber-300/70">معرف البنية</div>
                        <div className="text-sm font-mono font-bold text-amber-950 dark:text-amber-50 tabular-nums" dir="ltr">
                          {afResult.entryId}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-amber-800/70 dark:text-amber-300/70">متوسط الثقة pLDDT</div>
                        <div className={`text-lg font-mono font-bold tabular-nums ${getPlddtBadge(Number(afResult.meanPlddt) || 0).text}`} dir="ltr">
                          {afResult.meanPlddt} <span className="text-[11px] font-normal text-amber-700/60">/ 100</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-amber-800/70 dark:text-amber-300/70">الجين / الطول</div>
                        <div className="text-sm font-mono font-bold text-amber-950 dark:text-amber-50 tabular-nums" dir="ltr">
                          {afResult.gene} · {afResult.sequenceLength || '—'} aa
                        </div>
                      </div>
                    </div>

                    {/* Visual pLDDT Confidence Bar */}
                    {(() => {
                      const score = Math.min(100, Math.max(0, Number(afResult.meanPlddt) || 0));
                      const badge = getPlddtBadge(score);
                      return (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-amber-900 dark:text-amber-200">مؤشر جودة الطيّ الهيكلي</span>
                            <span className={`font-bold ${badge.text}`}>{badge.label}</span>
                          </div>
                          <div className="h-2 rounded-full bg-amber-200/60 dark:bg-white/10 overflow-hidden">
                            <div className={`h-full rounded-full transition-all ${badge.bar}`} style={{ width: `${score}%` }} />
                          </div>
                        </div>
                      );
                    })()}

                    <div className="text-xs text-amber-950 dark:text-amber-100 space-y-1 leading-relaxed">
                      <div><strong>البروتين:</strong> {afResult.proteinName}</div>
                      <div><strong>الكائن:</strong> {afResult.organism}</div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={`https://alphafold.ebi.ac.uk/entry/${afResult.entryId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-amber-700 transition-colors"
                      >
                        <ExternalLink size={12} /> العارض ثلاثي الأبعاد (3D)
                      </a>
                      {afResult.files.pdbUrl && (
                        <a href={afResult.files.pdbUrl} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono flex items-center gap-1.5 hover:border-amber-500">
                          <Download size={12} /> PDB
                        </a>
                      )}
                      {afResult.files.cifUrl && (
                        <a href={afResult.files.cifUrl} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono flex items-center gap-1.5 hover:border-amber-500">
                          <Download size={12} /> mmCIF
                        </a>
                      )}
                      {afResult.files.paeDocUrl && (
                        <a href={afResult.files.paeDocUrl} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono flex items-center gap-1.5 hover:border-amber-500">
                          <Download size={12} /> PAE JSON
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        jumpToMedicalConsult(
                          `اشرح لي الدور الحيوي والسريري لبروتين ${afResult.proteinName} (${afResult.gene} / ${afResult.entryId}) في جسم الإنسان وأهميته في الأمراض والعلاجات، علماً أن طول سلسلته ${afResult.sequenceLength || 'غير محدد'} حمضاً أمينياً ومتوسط ثقة AlphaFold لديه ${afResult.meanPlddt}.`
                        )
                      }
                      className="w-full py-2 px-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Stethoscope size={14} />
                      <span>اطلب من MedGemma شرح وظيفة هذا البروتين</span>
                      <ArrowUpLeft size={13} />
                    </button>
                  </div>
                )}
              </>
            )}

            {/* TAB 4: ALPHAMISSENSE VEP */}
            {activeTab === 'alphamissense' && (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold font-kufi text-amber-950 dark:text-amber-100 flex items-center gap-2">
                    <FlaskConical size={16} className="text-amber-600 dark:text-amber-400" />
                    AlphaMissense عبر Ensembl VEP
                  </h3>
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold">مجاني · وصول مباشر</span>
                </div>

                <p className="text-xs text-amber-800/80 dark:text-amber-200/75 leading-relaxed">
                  يتنبأ بضراوة الطفرات النقطية (<code dir="ltr" className="font-mono font-bold">AlphaMissense=1</code>) من خادم Ensembl REST API باستخدام إحداثي جيني أو معرف dbSNP أو صيغة HGVS.
                </p>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={amVariant}
                    onChange={(e) => {
                      setAmVariant(e.target.value);
                      safeLocalStorageSet('alphamissense_variant', e.target.value);
                    }}
                    placeholder="chr7:140753336:A>T أو rs113488022 أو ENST..."
                    className="flex-1 p-2.5 rounded-xl bg-amber-50/50 dark:bg-[#1f1b18] border border-amber-200/80 dark:border-amber-800/45 text-xs font-mono outline-none focus:border-amber-500"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => handleRunAlphaMissense()}
                    disabled={amLoading}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 shadow-xs"
                  >
                    {amLoading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                    تحليل الضراوة
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ALPHAMISSENSE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleRunAlphaMissense(p.id)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-amber-50/80 dark:bg-[#24201c] hover:bg-amber-100 dark:hover:bg-amber-900/35 text-amber-900 dark:text-amber-200 border border-amber-200/75 dark:border-amber-800/45 transition-colors"
                      dir="ltr"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {amError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{amError}</span>
                  </div>
                )}

                {amResult && (
                  <div className="space-y-3 p-4 rounded-xl bg-[#fbf6ea] dark:bg-[#12100e] border border-amber-200/80 dark:border-amber-800/45">
                    <div className="flex items-center justify-between gap-2 text-xs border-b border-amber-200/60 dark:border-amber-800/30 pb-2 flex-wrap">
                      <span>
                        التأثير الأشد: <strong className="font-mono text-amber-950 dark:text-amber-50" dir="ltr">{amResult.mostSevereConsequence}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-amber-800/75 dark:text-amber-300/75" dir="ltr">
                          {amResult.assembly} · {amResult.chromosome}:{amResult.position}
                        </span>
                        <button
                          type="button"
                          onClick={() => downloadJsonReport(`alphamissense-${Date.now()}.json`, amResult)}
                          className="p-1 rounded-lg hover:bg-amber-200/60 dark:hover:bg-white/10 text-amber-900 dark:text-amber-200"
                          title="تنزيل تقرير JSON"
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    </div>

                    {amResult.predictions.length === 0 ? (
                      <div className="text-xs text-amber-800/75 dark:text-amber-200/70">
                        لم تُسجّل درجات AlphaMissense لهذه النسخة (تأكد أن الطفرة missense ضمن منطقة مشفرة).
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-64 overflow-y-auto custom-scrollbar">
                        {amResult.predictions.slice(0, 6).map((hit, idx) => {
                          const score = hit.amPathogenicity ?? 0;
                          const badge = getAlphaMissenseBadge(hit.amPathogenicity, hit.amClass);
                          return (
                            <div key={idx} className={`p-3 rounded-xl border space-y-2 text-xs ${badge.box}`}>
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="font-mono font-bold text-amber-950 dark:text-amber-50 truncate" dir="ltr">
                                    {hit.geneSymbol} · {hit.aminoAcids}@{hit.proteinPosition} ({hit.transcriptId})
                                  </div>
                                  <div className="text-[11px] text-amber-800/75 dark:text-amber-200/75 font-mono" dir="ltr">
                                    SIFT: {hit.siftPrediction || '—'} · PolyPhen: {hit.polyphenPrediction || '—'}
                                  </div>
                                </div>
                                <div className="text-left shrink-0" dir="ltr">
                                  <div className={`font-mono font-bold tabular-nums text-base ${badge.text}`}>
                                    {hit.amPathogenicity?.toFixed(4)}
                                  </div>
                                </div>
                              </div>
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className={`font-bold ${badge.text}`}>{badge.label}</span>
                                  <span className="font-mono text-[10px] text-amber-800/70 dark:text-amber-200/70" dir="ltr">
                                    {hit.amClass}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-amber-200/60 dark:bg-white/10 overflow-hidden">
                                  <div className={`h-full rounded-full ${badge.bar}`} style={{ width: `${Math.min(100, Math.max(4, score * 100))}%` }} />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {amResult.predictions.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          jumpToMedicalConsult(
                            `فسّر لي الأهمية السريرية والطبية لنتيجة AlphaMissense للطفرة (${amVariant}): التصنيف الأشد ${amResult.mostSevereConsequence} وأبرز النتائج: ${JSON.stringify(amResult.predictions.slice(0, 3))}`
                          )
                        }
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Stethoscope size={14} />
                        <span>تحليل سريري للطفرة عبر MedGemma</span>
                        <ArrowUpLeft size={13} />
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Panel: Interactive Code Reference & HAI-DEF Matrix */}
          <div className="lg:col-span-6 space-y-4 bg-[#fffdf8] dark:bg-[#171412] p-4 sm:p-5 rounded-2xl border border-amber-200/75 dark:border-amber-800/40 shadow-xs flex flex-col">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold font-kufi text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <Code2 size={16} className="text-amber-600 dark:text-amber-400" />
                الاستدعاء البرمجي والوثائق الحية
              </h3>
              <div className="flex items-center gap-1 bg-amber-100/70 dark:bg-black/40 p-1 rounded-lg border border-amber-200/60 dark:border-amber-800/35">
                <button
                  type="button"
                  onClick={() => setCodeTab('python')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    codeTab === 'python'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'text-amber-900/75 dark:text-amber-200/75 hover:text-amber-950 dark:hover:text-white'
                  }`}
                >
                  Python SDK
                </button>
                <button
                  type="button"
                  onClick={() => setCodeTab('rest')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    codeTab === 'rest'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'text-amber-900/75 dark:text-amber-200/75 hover:text-amber-950 dark:hover:text-white'
                  }`}
                >
                  REST API
                </button>
              </div>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={copySnippet}
                className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 text-amber-100 border border-amber-400/30 text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                {copiedCode ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                {copiedCode ? 'تم النسخ' : 'نسخ'}
              </button>
              <pre
                dir="ltr"
                className="p-4 rounded-xl bg-[#181411] text-amber-100 text-xs font-mono overflow-x-auto leading-relaxed border border-amber-800/40 min-h-[210px] custom-scrollbar"
              >
                {codeTab === 'python' ? pythonSnippet : restSnippet}
              </pre>
            </div>

            {/* Interactive HAI-DEF Matrix Reference */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold font-kufi text-amber-950 dark:text-amber-100">
                  دليل النماذج الطبية المتخصصة (HAI-DEF)
                </div>
                <span className="text-[11px] text-amber-800/70 dark:text-amber-300/70">انقر للتطبيق السريع</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {HAI_DEF_CATALOG.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab('medical');
                      setMedPrompt(item.samplePrompt);
                    }}
                    className="text-right p-2.5 rounded-xl bg-amber-50/60 dark:bg-[#1e1a17] hover:bg-amber-100/75 dark:hover:bg-amber-900/25 border border-amber-200/75 dark:border-amber-800/40 hover:border-amber-400 transition-all text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono font-bold text-amber-950 dark:text-amber-100" dir="ltr">
                      <span>{item.name}</span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 truncate">{item.id}</span>
                    </div>
                    <p className="text-amber-800/80 dark:text-amber-200/75 mt-1 leading-relaxed">{item.scope}</p>
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/75 dark:border-amber-800/40 text-[11px] text-amber-950/85 dark:text-amber-200/85 leading-relaxed">
                <strong>تنبيه بحثي حول Med-Gemini:</strong> نموذج <strong>Med-Gemini</strong> هو نموذج بحثي داخلي غير متاح للاستخدام العام، وتُغني عنه نماذج <strong>MedGemma</strong> و<strong>TxGemma</strong> و<strong>MedLM</strong> المتوفرة رسمياً في المختبر هنا.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
