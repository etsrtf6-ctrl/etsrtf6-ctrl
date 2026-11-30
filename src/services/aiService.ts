import { safeLocalStorageGet, safeLocalStorageSet } from "../lib/utils";
import {
  DEVICE_ACCESS_SYSTEM_INSTRUCTION,
  extractDeviceActionCalls,
  requestAndExecuteDeviceAction,
  stripDeviceActionCalls,
} from "./deviceAccessService";

export const AI_PROVIDERS = {
  gemini: { 
    name: 'Google Gemini', 
    keyName: 'gemini_api_key', 
    baseURL: 'https://generativelanguage.googleapis.com/v1beta', 
    defaultModel: 'gemini-3.1-flash-lite',
    isFree: true,
    models: [
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.6-flash',
      'gemini-2.5-flash-lite',
      'gemini-3-flash-preview',
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-3.1-pro-preview',
      'gemini-3.1-flash-lite-preview',
      'gemini-3.8-live',
      'gemini-omni-1.1-flash',
      'gemini-2.5-pro',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash-lite',
      'gemini-2.0-pro',
      'gemini-2.0-pro-exp-02-05',
      'gemini-2.0-flash-thinking',
      'gemini-2.0-flash-thinking-exp-01-21',
      'gemini-1.5-pro',
      'gemini-1.5-flash-8b',
      'gemini-pro',
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-3.1-flash-tts-preview',
      'gemini-2.5-flash-preview-tts',
      'gemini-2.5-pro-preview-tts',
      'gemini-3.5-transcribe',
      'gemini-2.5-flash-image',
      'gemini-3.1-flash-image',
      'gemini-3.1-flash-lite-image',
      'gemini-3-pro-image',
      'gemini-3-pro-image-preview',
      'gemini-3.1-flash-image-preview',
      'gemini-nano-banana-2.1',
      'imagen-3.0-generate-002',
      'imagen-3.0-generate-001',
      'imagen-3.0-fast-generate-001',
    ]
  },
  groq: { 
    name: 'Groq', 
    keyName: 'groq_api_key', 
    baseURL: 'https://api.groq.com/openai/v1', 
    defaultModel: 'llama-3.3-70b-versatile',
    isFree: true,
    models: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'deepseek-r1-distill-llama-70b',
      'qwen-qwq-32b',
      'llama-3.2-90b-vision-preview',
      'mixtral-8x7b-32768',
      'gemma2-9b-it'
    ]
  },
  deepseek: { 
    name: 'DeepSeek', 
    keyName: 'deepseek_api_key', 
    baseURL: 'https://api.deepseek.com/v1', 
    defaultModel: 'deepseek-chat',
    isFree: false,
    models: ['deepseek-v4-pro', 'deepseek-v4-flash', 'deepseek-chat', 'deepseek-reasoner']
  },
  openrouter: { 
    name: 'OpenRouter (Free Models)', 
    keyName: 'openrouter_api_key', 
    baseURL: 'https://openrouter.ai/api/v1', 
    defaultModel: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    isFree: true,
    models: [
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      'openrouter/free',
      'google/gemma-4-31b-it:free',
      'google/gemma-4-26b-a4b-it:free',
      'nvidia/nemotron-3.5-lightning:free',
      'baidu/ernie-5.5-flash-preview:free'
    ]
  },
  routeway: {
    name: 'Routeway (Free Models)',
    keyName: 'routeway_api_key',
    baseURL: 'https://api.routeway.ai/v1',
    defaultModel: 'step-3.5-flash:free',
    isFree: true,
    models: [
      'step-3.5-flash:free',
      'arcee-ai/trinity-large-preview:free',
      'nvidia/nemotron-3-nano-30b-a3b:free',
      'mistral/devstral-2-2512:free',
      'minimax/minimax-m2:free',
      'nvidia/nemotron-nano-9b-v2:free',
      'deepseek/r1-distill-qwen-32b:free',
      'meta/llama-3.3-70b-instruct:free',
      'meta/llama-3.2-3b-instruct:free',
      'meta/llama-3.2-1b-instruct:free',
      'meta/llama-3.1-8b-instruct:free',
      'mistral/mistral-nemo-instruct:free',
      'moonshotai/kimi-k2-0905:free',
      'openai/gpt-oss-120b:free',
      'z-ai/glm-4.5-air:free',
      'deepseek-r1:free',
      'deepseek-v3:free'
    ]
  },
  pollinations: {
    name: 'Pollinations (Free Images)',
    keyName: '',
    baseURL: 'https://image.pollinations.ai/prompt',
    defaultModel: 'flux',
    isFree: true,
    models: ['flux', 'turbo', 'sana']
  },
  pollinations_text: {
    name: 'Pollinations Text (Free)',
    keyName: '',
    baseURL: 'https://text.pollinations.ai/openai',
    defaultModel: 'openai-fast',
    isFree: true,
    models: ['openai-fast', 'openai', 'deepseek-reasoning', 'llama', 'qwen']
  },
  mistral: { 
    name: 'Mistral', 
    keyName: 'mistral_api_key', 
    baseURL: 'https://api.mistral.ai/v1', 
    defaultModel: 'mistral-small-latest',
    isFree: false,
    models: [
      'mistral-small-latest',
      'mistral-medium-latest',
      'mistral-large-latest',
      'open-mistral-7b',
      'open-mixtral-8x7b'
    ]
  },
  huggingface: { 
    name: 'Hugging Face', 
    keyName: 'hf_api_key', 
    baseURL: 'https://router.huggingface.co/v1', 
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    isFree: true,
    models: [
      'google/medgemma-4b-it',
      'google/medgemma-1.5-4b-it',
      'google/medgemma-27b-text-it',
      'google/txgemma-9b-chat',
      'google/txgemma-27b-chat',
      'Qwen/Qwen2.5-72B-Instruct',
      'meta-llama/Llama-3.3-70B-Instruct',
      'deepseek-ai/DeepSeek-R1-Distill-Qwen-32B'
    ]
  },
  opencode: {
    name: 'OpenCode (Build · Zen)',
    keyName: '',
    baseURL: 'https://opencode.ai/inference/openai/v1',
    defaultModel: 'big-pickle',
    isFree: true,
    models: [
      'big-pickle',
      'nemotron-3.5-lightning-free',
      'flint-40b-free',
      'nemotron-3.5-super-vl-free',
      'beam-free',
      'deepseek-v4.1-flash-free',
      'seaglass-alpha-free',
      'hy4-flash-free',
      'iceman-free',
      'mimo-v2.6-flash-free',
      'tidepool-alpha-free',
      'deepseek-v4.1-flash',
      'deepseek-v4-pro',
      'glm-5.3',
      'glm-5.3-flash',
      'kimi-k2.7-code',
      'kimi-k3',
      'minimax-m2.5',
      'minimax-m2.7',
      'minimax-m3',
      'mistral-large-4',
      'qwen3.5-plus',
      'qwen3.6-plus',
      'qwen3.8-flash',
      'qwen3.8-max',
      'claude-sonnet-4-6',
      'claude-sonnet-5',
      'claude-sonnet-5-5',
      'claude-opus-4-7',
      'claude-opus-4-8',
      'claude-opus-5',
      'claude-opus-5-5',
      'claude-haiku-4-5',
      'claude-haiku-5-5',
      'claude-fable-5',
      'claude-fable-5-1',
      'claude-fable-5-2',
      'gpt-5',
      'gpt-5-codex',
      'gpt-5-nano',
      'gpt-5.1',
      'gpt-5.2',
      'gpt-5.3-codex',
      'gpt-5.4',
      'gpt-5.4-mini',
      'gpt-5.4-nano',
      'gpt-5.4-pro',
      'gpt-5.5',
      'gpt-5.5-pro',
      'gpt-5.6-luna',
      'gpt-5.6-sol',
      'gpt-5.6-terra',
      'gpt-6-astra',
      'gpt-6-sol',
      'gpt-6.1-sol',
      'gpt-6-luna',
      'gpt-6.2-sol',
      'gpt-6.2-astra',
      'grok-4.5',
      'grok-4.6',
      'grok-4.7',
      'grok-build-0.1',
      'muse-spark-1.2',
      'muse-spark-1.3',
      'muse-wonder-1.0',
      'muse-ember-1.0',
    ]
  },
  alphagenome: {
    name: 'Google DeepMind AlphaGenome',
    keyName: 'alphagenome_api_key',
    baseURL: 'dns:///gdmscience.googleapis.com:443',
    defaultModel: 'alphagenome-2',
    isFree: true,
    models: ['alphagenome-2', 'alphagenome-1', 'alphagenome-atlas']
  },
  deepmind_med: {
    name: 'DeepMind Medical & Bio AI',
    keyName: 'vertex_access_token',
    baseURL: 'https://alphafold.ebi.ac.uk/api/prediction',
    defaultModel: 'alphafold-db',
    isFree: true,
    models: [
      'alphafold-db',
      'alphamissense-vep',
      'google/medgemma-4b-it',
      'google/medgemma-1.5-4b-it',
      'google/medgemma-27b-text-it',
      'google/medgemma-27b-it',
      'google/txgemma-9b-chat',
      'google/txgemma-27b-chat',
      'medlm-medium',
      'medlm-large',
      'med-palm-2',
      'google/medsiglip-448',
      'google/hear',
      'google/derm-foundation',
      'google/cxr-foundation',
      'google/path-foundation',
      'google/medasr',
      'alphagenome-2',
      'alphagenome-1',
      'alphagenome-atlas'
    ]
  },
};

export type AIProviderKey = keyof typeof AI_PROVIDERS;

export const isGeminiTextModel = (model?: string | null): boolean => {
  const clean = (model || '').trim().toLowerCase();
  if (!clean) return false;
  if (
    clean.includes('tts') ||
    clean.includes('image') ||
    clean.includes('imagen') ||
    clean.includes('nano-banana') ||
    clean.includes('transcribe') ||
    clean.includes('embedding')
  ) {
    return false;
  }
  return clean.startsWith('gemini-') || clean === 'gemini' || clean.startsWith('models/gemini-');
};

export const getPreferredGeminiModel = (): string => {
  const candidates = [
    safeLocalStorageGet('preferred_gemini_model'),
    safeLocalStorageGet('midad_model_gemini'),
    safeLocalStorageGet('ai_model_gemini'),
  ];
  for (const candidate of candidates) {
    if (isGeminiTextModel(candidate)) {
      return candidate!.trim().replace(/^models\//, '');
    }
  }
  const legacyMidad = safeLocalStorageGet('midad_model');
  if (legacyMidad) {
    const raw = legacyMidad.includes('|') ? legacyMidad.split('|')[1] : legacyMidad;
    if (isGeminiTextModel(raw)) {
      return raw.trim().replace(/^models\//, '');
    }
  }
  return AI_PROVIDERS.gemini.defaultModel;
};

export const sanitizeGeminiModel = (model?: string | null, kind: 'text' | 'tts' | 'image' = 'text'): string => {
  const clean = (model || '').trim();
  const defaults = {
    text: getPreferredGeminiModel(),
    tts: 'gemini-3.8-flash-lite-tts',
    image: 'gemini-2.5-flash-image',
  };
  if (!clean) {
    return defaults[kind];
  }
  if (kind === 'text' && !isGeminiTextModel(clean)) {
    return defaults.text;
  }
  return clean;
};

export const getSavedProviderModel = (provider: AIProviderKey, scope: 'midad' | 'ai' = 'midad'): string => {
  const providerConfig = AI_PROVIDERS[provider] as any;
  const availableModels = getDynamicModelsList(provider);
  const candidates: Array<string | null> = [
    safeLocalStorageGet(`ai_model_${provider}`),
    safeLocalStorageGet(`midad_model_${provider}`),
    safeLocalStorageGet(`${scope}_model_${provider}`),
  ];

  if (provider === 'gemini') {
    candidates.push(safeLocalStorageGet('preferred_gemini_model'));
  } else if (provider === 'alphagenome') {
    candidates.push(safeLocalStorageGet('alphagenome_selected_model'));
  } else if (provider === 'deepmind_med') {
    candidates.push(safeLocalStorageGet('deepmind_med_selected_model'));
  }

  const legacyMidad = safeLocalStorageGet('midad_model');
  if (legacyMidad) {
    if (legacyMidad.includes('|')) {
      const [legacyProv, legacyMod] = legacyMidad.split('|');
      if (legacyProv === provider && legacyMod) {
        candidates.push(legacyMod);
      }
    } else if (safeLocalStorageGet('midad_provider') === provider) {
      candidates.push(legacyMidad);
    }
  }

  for (const raw of candidates) {
    if (!raw) continue;
    const clean = (raw.includes('|') ? raw.split('|')[1] : raw).trim();
    if (!clean) continue;
    if (provider === 'gemini') {
      if (isGeminiTextModel(clean) || availableModels.includes(clean)) {
        return clean;
      }
    } else if (availableModels.length === 0 || availableModels.includes(clean)) {
      return clean;
    }
  }

  return providerConfig?.defaultModel || '';
};

export const saveProviderModel = (
  provider: AIProviderKey,
  model: string,
  scope: 'midad' | 'ai' = 'midad',
  silent: boolean = false
): void => {
  const cleanModel = (model.includes('|') ? model.split('|')[1] : model).trim();
  if (!cleanModel) return;

  // Save universally across all scope keys to prevent resetting between menus and tabs
  safeLocalStorageSet(`ai_model_${provider}`, cleanModel);
  safeLocalStorageSet(`midad_model_${provider}`, cleanModel);
  safeLocalStorageSet(`${scope}_model_${provider}`, cleanModel);
  safeLocalStorageSet('midad_model', `${provider}|${cleanModel}`);
  safeLocalStorageSet('ai_provider', provider);
  safeLocalStorageSet('midad_provider', provider);

  if (provider === 'gemini' && isGeminiTextModel(cleanModel)) {
    safeLocalStorageSet('preferred_gemini_model', cleanModel);
  } else if (provider === 'alphagenome') {
    safeLocalStorageSet('alphagenome_selected_model', cleanModel);
  } else if (provider === 'deepmind_med') {
    safeLocalStorageSet('deepmind_med_selected_model', cleanModel);
    if (cleanModel.startsWith('alphagenome')) {
      safeLocalStorageSet('alphagenome_selected_model', cleanModel);
    }
  }

  if (!silent && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('provider_model_updated', { detail: { provider, model: cleanModel, scope } }));
    window.dispatchEvent(new CustomEvent('models_updated'));
  }
};


export const VOICES = (() => {
  const FIRST_NAMES = [
    'طارق', 'ليلى', 'سليم', 'بدر', 'نور', 'فجر', 'وسيم', 'زهراء', 'جلال', 'أمل',
    'رامي', 'نورة', 'حسن', 'سلمى', 'حمزة', 'لينا', 'عمر', 'مارية', 'زيد', 'هدى',
    'يحيى', 'عائشة', 'علي', 'فاطمة', 'خالد', 'سارة', 'إبراهيم', 'منى', 'يوسف', 'داليا',
    'حميد', 'رانيا', 'سامي', 'أميرة', 'فارس', 'ندى', 'كريم', 'جنى', 'ماجد', 'ليان',
    'فادي', 'أنس', 'مريم', 'بلال', 'خديجة', 'عبد الرحمن', 'رقية', 'جعفر', 'زينب', 'حذيفة',
    'سمية', 'سلمان', 'أسماء', 'سعد', 'صفية', 'مالك', 'تسنيم', 'ياسر', 'غالية', 'معاذ',
    'غيث', 'إلياس', 'أروى', 'حسام', 'ريما', 'صالح', 'منى', 'طلال', 'نادية', 'زياد'
  ];

  const STYLES = [
    'الحجازي', 'النجدي', 'الشامي', 'المصري', 'المغربي', 'العراقي', 'اليمني', 'القرطبي',
    'الأندلسي', 'الخاشع', 'الوقور', 'النديم', 'الصافي', 'الجهوري', 'الرخيم', 'العذب',
    'الوديع', 'المطمئن', 'المرشد', 'الرشيد', 'البليغ', 'التعليمي', 'الهادئ', 'السلس',
    'المرتل', 'المجود', 'السريع', 'البطيء', 'المتزن', 'المهيب', 'الرحيم', 'الودود',
    'الحكيم', 'المشرق', 'الروحي', 'الباكي', 'المنشاوي النبرة', 'الحصري الأداء', 'البنا المحاكي',
    'الندى الصافي', 'الترتيل المريح'
  ];

  const DESCRIPTIONS = [
    'نبرة هادئة تلامس القلوب، مثالية للتلاوة الطويلة وتدبر الآيات.',
    'وضوح فائق في مخارج الحروف والصفات، ممتاز لتعليم القرآن وحفظ الآيات.',
    'صوت جهوري يملأ النفس مهابة وخشوعاً عند تلاوة آيات الوعيد والوعد.',
    'ترتيل سلس ومريح للأذن، مثالي للاستماع المتواصل أثناء العمل أو الراحة.',
    'نغمة روحانية دافئة بنبرة وقورة تجمع بين السكينة والإتقان المتناهي.',
    'صوت عذب نقي كنسيم الفجر، يبعث الأمل والطمأنينة في النفس.',
    'أداء كلاسيكي فخم بنبرة مهيبة تحاكي أسلوب كبار قراء الحرمين الشريفين.',
    'صوت رقيق وهادئ جداً، ممتاز للاستماع قبل النوم أو في خلوات العبادة.',
    'قراءة حدر سريعة متزنة، ممتازة لمراجعة الحفظ اليومي وتثبيت الآيات والسور.',
    'ترتيل متقن بمخارج حروف واضحة جداً ونبرة دافئة قريبة من القلب.',
    'صوت وقور بنبرة عميقة، يجسد الخشوع والتدبر في كل كلمة وآية.',
    'صوت حيوي ممتلئ بالطاقة والنقاء، يعطي نشاطاً وحيوية أثناء الاستماع.',
    'أداء متمكن يجمع بين عذوبة الصوت وقوة النبرة، مناسب لجميع السور.',
    'نبرة مطمئنة تحمل السكينة والسلام، تريح البال وتذهب الحزن والهم.',
    'صوت خاشع يميل إلى التباكي والتدبر، يؤثر في النفوس ويزيد الخشوع.',
    'تلاوة ندية ناصعة النقاء، تبرز جمال اللحن القرآني ومخارج الحروف بدقة.',
    'أداء تقليدي عريق بروح من عبق التاريخ والقرون الأولى، يملأ الصدر إيماناً.',
    'صوت عذب انسيابي كجريان الماء، مريح للغاية ومناسب لتكرار الآيات.',
    'صوت جهوري رصين ومحكم، يبث القوة والوقار في تلاوة سور القرآن الكريم.',
    'ترتيل تعليمي متزن مع وقفات دقيقة تتيح للمستمع ترديد الآيات والتعلم.',
    'نبرة صافية ممتدة الأصوات، تناسب المقامات الروحية الهادئة والمريحة.',
    'تلاوة وقورة بنبرة متوسطة تجمع بين السرعة والتدبر، مثالية للورد اليومي.',
    'صوت عذب ذو صدى طبيعي رائع، يملأ أركان الغرفة بالبهجة والسكينة.',
    'أداء مميز بنكهة مشرقية أصيلة، يجذب الأسماع والقلوب من أول آية.',
    'نبرة دافئة ومحببة جداً للأطفال، تشجعهم على الاستماع والمحاكاة والحفظ.',
    'صوت شجي يجمع بين الرقة والقوة، يعبر عن جمال وإعجاز الكلمات القرآنية.',
    'ترتيل هادئ بمستويات صوت متزنة وبدون تذبذب، يعين على التركيز العميق.',
    'صوت وقور يناسب السور المكية وآيات القصص والتدبر العميق في الكون.',
    'تلاوة منعشة وصافية بنبرة حيوية تبث النشاط والراحة في ذات الوقت.',
    'أداء فخم ومخارج حروف ذهبية، تليق بعظمة ومكانة كلام رب العالمين.'
  ];

  const baseVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Zephyr'];
  
  const voicesList = [
    { id: 'Zephyr', name: 'Zephyr', desc: 'متوازن وعصري', baseVoice: 'Zephyr' },
    { id: 'Kore', name: 'Kore', desc: 'لطيف ودافئ', baseVoice: 'Kore' },
    { id: 'Puck', name: 'Puck', desc: 'احترافي وواضح', baseVoice: 'Puck' },
    { id: 'Charon', name: 'Charon', desc: 'قوي وعميق', baseVoice: 'Charon' },
    { id: 'Fenrir', name: 'Fenrir', desc: 'رنان ومؤثر', baseVoice: 'Fenrir' },
    { id: 'Aoede', name: 'Aoede', desc: 'ناعم ومتطور', baseVoice: 'Aoede' },
    { id: 'Leda', name: 'Leda', desc: 'حيوي ونقي', baseVoice: 'Leda' },
    { id: 'Tariq', name: 'Tariq', desc: 'قوي وحكيم - مستوحى من وقار التلاوات التقليدية', baseVoice: 'Charon' },
    { id: 'Layl', name: 'Layl', desc: 'هادئ ليلي - مثالي للتلاوة الخاشعة والتأمل', baseVoice: 'Aoede' },
    { id: 'Safa', name: 'Safa', desc: 'عالي ونقي - مناسب للقراءات السريعة والواضحة', baseVoice: 'Puck' },
    { id: 'Badr', name: 'Badr', desc: 'قوي ورنان - صوت جهوري يعطي هيبة للتلاوة', baseVoice: 'Fenrir' },
    { id: 'Noor', name: 'Noor', desc: 'لطيف ودافئ - نبرة مطمئنة تلامس القلوب', baseVoice: 'Kore' },
    { id: 'Fajr', name: 'Fajr', desc: 'نقي وحيوي - بداية مشرقة ومنعشة للتلاوة', baseVoice: 'Leda' },
    { id: 'Waseem', name: 'Waseem', desc: 'احترافي - أداء منضبط ومناسب للتعليم', baseVoice: 'Puck' },
    { id: 'Zahra', name: 'Zahra', desc: 'متطور - لمسة عصرية في الأداء', baseVoice: 'Aoede' },
    { id: 'Jalal', name: 'Jalal', desc: 'عميق - صوت يملأ المكان بالخشوع', baseVoice: 'Fenrir' },
    { id: 'Amal', name: 'Amal', desc: 'مليء بالأمل - صوت يبعث الراحة والسكينة', baseVoice: 'Kore' },
    { id: 'Rami', name: 'Rami', desc: 'حيوي - أداء نشط وقوي', baseVoice: 'Charon' },
    { id: 'Noura', name: 'Noura', desc: 'ناعم - رقة في الأداء', baseVoice: 'Leda' },
    { id: 'Hassan', name: 'Hassan', desc: 'ودود - صوت قريب من القلب', baseVoice: 'Puck' },
    { id: 'Salma', name: 'Salma', desc: 'رقيق - عذوبة في التلاوة', baseVoice: 'Aoede' },
    { id: 'Hamza', name: 'Hamza', desc: 'قوي - صوت جبل ثابت', baseVoice: 'Fenrir' },
    { id: 'Lina', name: 'Lina', desc: 'صافي - نقاء عالٍ في الصوت', baseVoice: 'Kore' },
    { id: 'Omar', name: 'Omar', desc: 'وقور - هيبة وخشوع', baseVoice: 'Charon' },
    { id: 'Marya', name: 'Marya', desc: 'مؤثر - عاطفة في الأداء', baseVoice: 'Aoede' },
    { id: 'Zaid', name: 'Zaid', desc: 'رصين - أداء متزن', baseVoice: 'Puck' },
    { id: 'Huda', name: 'Huda', desc: 'مرشد - توضيح مخارج الحروف', baseVoice: 'Leda' },
    { id: 'Yahya', name: 'Yahya', desc: 'حيوي - طاقة في القراءة', baseVoice: 'Fenrir' },
    { id: 'Aisha', name: 'Aisha', desc: 'لطيف - نعومة ووضوح', baseVoice: 'Kore' },
    { id: 'Ali', name: 'Ali', desc: 'واضح - دقة في الأداء', baseVoice: 'Puck' },
    { id: 'Fatima', name: 'Fatima', desc: 'خشوع - ترتيل خاشع', baseVoice: 'Aoede' },
    { id: 'Khalid', name: 'Khalid', desc: 'رخيم - صوت مريح للأذن', baseVoice: 'Charon' },
    { id: 'Sarah', name: 'Sarah', desc: 'عذب - سلاسة في التلاوة', baseVoice: 'Kore' },
    { id: 'Ibrahim', name: 'Ibrahim', desc: 'رزين - وقار وثبات', baseVoice: 'Fenrir' },
    { id: 'Mona', name: 'Mona', desc: 'مطمئن - سكينة في الصوت', baseVoice: 'Kore' },
    { id: 'Yusuf', name: 'Yusuf', desc: 'جذاب - أداء يشد الانتباه', baseVoice: 'Zephyr' },
    { id: 'Layla', name: 'Layla', desc: 'رقيق - هدوء وسلام', baseVoice: 'Aoede' },
    { id: 'Mustafa', name: 'Mustafa', desc: 'متمكن - أداء قوي', baseVoice: 'Charon' },
    { id: 'Dalia', name: 'Dalia', desc: 'صافي - وضوح تام', baseVoice: 'Leda' },
    { id: 'Hamid', name: 'Hamid', desc: 'وديع - طمأنينة', baseVoice: 'Kore' },
    { id: 'Rania', name: 'Rania', desc: 'دافئ - عاطفة نبيلة', baseVoice: 'Aoede' },
    { id: 'Sami', name: 'Sami', desc: 'سلس - أداء انسيابي', baseVoice: 'Puck' },
    { id: 'Amira', name: 'Amira', desc: 'راقي - أداء فخم', baseVoice: 'Leda' },
    { id: 'Faris', name: 'Faris', desc: 'حماسي - قوة وشجاعة', baseVoice: 'Fenrir' },
    { id: 'Nada', name: 'Nada', desc: 'لطيف - رقة وجمال', baseVoice: 'Kore' },
    { id: 'Kareem', name: 'Kareem', desc: 'كريم - صوت سخي', baseVoice: 'Charon' },
    { id: 'Jana', name: 'Jana', desc: 'براق - إشراق في الصوت', baseVoice: 'Leda' },
    { id: 'Majid', name: 'Majid', desc: 'مهيب - جلال في القراءة', baseVoice: 'Fenrir' },
    { id: 'Layan', name: 'Layan', desc: 'ناعم - انسيابية كاملة', baseVoice: 'Aoede' },
    { id: 'Fadi', name: 'Fadi', desc: 'صريح - وضوح مباشر', baseVoice: 'Puck' }
  ];

  const generatedIds = new Set(voicesList.map(v => v.id.toLowerCase()));

  let index = 1;
  while (voicesList.length < 1000) {
    const firstName = FIRST_NAMES[index % FIRST_NAMES.length];
    const style = STYLES[(index * 3) % STYLES.length];
    const baseVoice = baseVoices[(index * 7) % baseVoices.length];
    const desc = DESCRIPTIONS[(index * 13) % DESCRIPTIONS.length];

    const voiceName = `${firstName} ${style}`;
    const id = `Voice_${index}`;

    if (!generatedIds.has(id.toLowerCase())) {
      voicesList.push({
        id,
        name: voiceName,
        desc: `${desc} (صوت أساسي: ${baseVoice})`,
        baseVoice
      });
      generatedIds.add(id.toLowerCase());
    }
    index++;
  }

  return voicesList;
})();

export const getDynamicModelsList = (provider: AIProviderKey): string[] => {
  const curated: string[] = [...((AI_PROVIDERS[provider] as any).models || [(AI_PROVIDERS[provider] as any).defaultModel])];
  let models: string[] = [...curated];
  const cached = safeLocalStorageGet(`dynamic_models_${provider}`);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        models = Array.from(new Set(parsed.filter((m): m is string => typeof m === 'string')));
      }
    } catch (e) {
      console.error("Error parsing dynamic models from localStorage:", e);
    }
  }

  if (provider === 'opencode') {
    return Array.from(new Set([...curated, ...models])).filter(
      (m) => !m.toLowerCase().startsWith('gemini-') && !m.toLowerCase().startsWith('imagen-')
    );
  }

  if (provider === 'gemini' || provider === 'alphagenome' || provider === 'deepmind_med' || provider === 'deepseek') {
    return Array.from(new Set([...curated, ...models]));
  }

  return models;
};

export const getDynamicImageModelsList = (provider: AIProviderKey): string[] => {
  if (provider === 'gemini') {
    const curatedImage = [
      'gemini-2.5-flash-image',
      'gemini-3.1-flash-image',
      'gemini-3.1-flash-lite-image',
      'gemini-3-pro-image',
      'gemini-3-pro-image-preview',
      'gemini-3.1-flash-image-preview',
      'gemini-nano-banana-2.1',
      'imagen-3.0-generate-002',
      'imagen-3.0-generate-001',
      'imagen-3.0-fast-generate-001',
    ];
    const dynamicAll = getDynamicModelsList('gemini');
    const dynamicImage = dynamicAll.filter(
      (m) => m.includes('image') || m.includes('nano-banana') || m.includes('imagen')
    );
    return Array.from(new Set([...curatedImage, ...dynamicImage]));
  }
  if (provider === 'pollinations') {
    return Array.from(new Set(['flux', 'turbo', 'sana', ...getDynamicModelsList('pollinations')]));
  }
  return getDynamicModelsList(provider);
};

const parseJsonResponseSafe = async <T = any>(response: Response, contextLabel: string): Promise<T> => {
  const rawText = await response.text().catch(() => '');
  const trimmed = rawText.trim();
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const looksLikeHtml = contentType.includes('text/html') || /^<(?:!doctype|html|head|body)\b/i.test(trimmed);

  if (looksLikeHtml) {
    throw new Error(
      `استجاب الخادم بصفحة ويب (HTML ${response.status}) بدلاً من بيانات JSON عند الاتصال بـ ${contextLabel}. حدّث الصفحة أو تحقق من تشغيل الخادم.`
    );
  }

  if (!trimmed) {
    throw new Error(`استجابة فارغة من الخادم (${response.status}) عند الاتصال بـ ${contextLabel}.`);
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`استجابة غير صالحة (ليست JSON) من ${contextLabel} (${response.status}).`);
  }
};

export const fetchAndUpdateModels = async (provider: AIProviderKey, apiKey?: string): Promise<string[]> => {
  const response = await fetch(`/api/models/${provider}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ apiKey: provider === 'gemini' ? '' : (apiKey || '') })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    let errMsg = `خطأ من الخادم: ${response.status}`;
    try {
      const errData = JSON.parse(errText);
      errMsg = errData.error?.message || errData.error || errMsg;
    } catch {
      if (errText && !/^<(?:!doctype|html)/i.test(errText.trim())) {
        errMsg = errText.slice(0, 180);
      }
    }
    throw new Error(errMsg);
  }

  const data = await parseJsonResponseSafe<{ models?: string[] }>(response, `تحديث نماذج ${provider}`);
  if (Array.isArray(data.models) && data.models.length > 0) {
    safeLocalStorageSet(`dynamic_models_${provider}`, JSON.stringify(data.models));
    window.dispatchEvent(new CustomEvent('models_updated', { detail: { provider } }));
    return data.models;
  }
  return getDynamicModelsList(provider);
};

let lastFetchTime = 0;
let cachedResults: Record<string, string[]> | null = null;

export const initModelUpdater = () => {
  setInterval(async () => {
    try {
      await fetchAllProvidersModels(true);
    } catch (e) {
      console.error("Failed to automatically update AI models:", e);
    }
  }, 60 * 60 * 1000);
};

export const fetchAllProvidersModels = async (force: boolean = false): Promise<Record<string, string[]>> => {
  const now = Date.now();
  if (!force && cachedResults && (now - lastFetchTime < 5 * 60 * 1000)) {
    return cachedResults;
  }

  const providers = Object.keys(AI_PROVIDERS) as AIProviderKey[];
  const results: Record<string, string[]> = {};

  await Promise.allSettled(
    providers.map(async (provider) => {
      try {
        const keyName = (AI_PROVIDERS[provider] as any).keyName;
        const key = provider === 'gemini' ? '' : (keyName ? (safeLocalStorageGet(keyName) || '') : '');
        const models = await fetchAndUpdateModels(provider, key);
        if (models.length > 0) {
          results[provider] = models;
        }
      } catch (e) {
        console.warn(`Failed to fetch models for ${provider}:`, e);
      }
    })
  );

  lastFetchTime = Date.now();
  cachedResults = results;
  window.dispatchEvent(new CustomEvent('models_updated'));
  return results;
};

export interface ImageGenerationConfig {
  width?: number;
  height?: number;
  aspectRatio?: '1:1' | '3:4' | '4:3' | '9:16' | '16:9';
  seed?: number;
  model?: string;
}

export const generateImage = async (prompt: string, preferredProvider: AIProviderKey, config?: ImageGenerationConfig): Promise<string> => {
  let processedPrompt = prompt.trim();
  if (processedPrompt.length > 500) {
    processedPrompt = processedPrompt.substring(0, 500);
  }

  try {
    if (preferredProvider === 'pollinations') {
      return await generateImageWithProvider(processedPrompt, 'pollinations', config);
    }
    return await generateImageWithProvider(processedPrompt, 'gemini', config);
  } catch (error) {
    console.warn(`Server-side Gemini image generation failed, falling back to Pollinations:`, error);
    return await generateImageWithProvider(processedPrompt, 'pollinations', { ...config, model: 'flux' });
  }
};

const generateImageWithProvider = async (prompt: string, provider: AIProviderKey, config?: ImageGenerationConfig): Promise<string> => {
  const providerConfig = AI_PROVIDERS[provider] as any;
  const model = config?.model || providerConfig.defaultModel;

  if (provider === 'gemini') {
    const response = await fetch('/api/gemini/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        config: {
          ...config,
          model: sanitizeGeminiModel(config?.model, 'image'),
        }
      })
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || response.statusText || "فشل توليد الصورة من جيميناي.");
    }
    const data = await parseJsonResponseSafe<{ data?: string }>(response, 'توليد الصور');
    if (data.data) {
      return data.data;
    }
    throw new Error("لم يتم استلام بيانات الصورة من الخادم.");
  }

  if (provider === 'pollinations') {
    const seed = config?.seed || Math.floor(Math.random() * 1000000);
    const width = config?.width || 1024;
    const height = config?.height || 1024;
    const encodedPrompt = encodeURIComponent(prompt);
    const cleanModel = (model && model.trim()) ? model.trim().split(':')[0] : 'flux';
    return `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&model=${encodeURIComponent(cleanModel)}&seed=${seed}&nologo=true&enhance=true`;
  }

  throw new Error(`البوابة لا تدعم الموفر ${provider} حالياً.`);
};

export const generateSmartPrompt = async (userInput: string, provider: AIProviderKey, model: string): Promise<string> => {
  const systemPrompt = `You are an expert Image Prompt Engineer for models like Midjourney, Flux, and DALL-E.
Your task is to transform a simple user description into a precise, concise, and professional English prompt.
Focus on lighting, composition, and key artistic details without hyperbole, over-exaggeration, or unnecessary complexity.
The prompt must be highly accurate, straightforward, and easy for image generation models to execute.
IMPORTANT:
- Keep the prompt concise, under 50 words to prevent errors or execution failures.
- Output ONLY the English prompt.
- DO NOT include any Arabic text.
- DO NOT include any conversational filler or introductions.
- If the input is in Arabic, translate the core concept to English precisely.
- Ensure the output is a single paragraph of descriptive, precise, and non-exaggerated English text.`;

  const promptModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError = null;

  for (const promptModel of promptModels) {
    try {
      const response = await callAIWithFailover('gemini', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userInput }
      ], promptModel, { allowProviderFallback: true });

      let result = response.content.trim();
      result = result.replace(/^(Here is your prompt:|Prompt:|الوصف:)\s*/i, '');
      return result;
    } catch (err) {
      lastError = err;
    }
  }

  try {
    const response = await callAIWithFailover(provider, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userInput }
    ], model, { allowProviderFallback: true });
    let result = response.content.trim();
    result = result.replace(/^(Here is your prompt:|Prompt:|الوصف:)\s*/i, '');
    return result;
  } catch (err) {
    throw lastError || err;
  }
};

export const generateShortArabicSummary = async (userInput: string, provider: AIProviderKey, model: string): Promise<string> => {
  const systemPrompt = `أنت خبير في تلخيص الأوصاف البصرية.
مهمتك هي تحويل وصف المستخدم إلى جملة قصيرة ومركزة باللغة العربية الفصحى تصف الصورة.
يجب ألا تتجاوز الجملة 7 كلمات.
أعد الجملة فقط، بدون أي مقدمات أو تعليقات.`;

  const promptModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError = null;

  for (const promptModel of promptModels) {
    try {
      const response = await callAIWithFailover('gemini', [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userInput }
      ], promptModel, { allowProviderFallback: true });
      return response.content.trim().split(/\s+/).slice(0, 7).join(' ');
    } catch (err) {
      lastError = err;
    }
  }

  try {
    const response = await callAIWithFailover(provider, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userInput }
    ], model, { allowProviderFallback: true });
    return response.content.trim().split(/\s+/).slice(0, 7).join(' ');
  } catch (err) {
    throw lastError || err;
  }
};

export const generateDua = async (provider: AIProviderKey, model?: string): Promise<{ title: string; arabic: string; translation: string; source: string }> => {
  const systemPrompt = `أنت خبير في الأدعية المأثورة والشرعية.
مهمتك هي توليد دعاء يومي جديد، أصيل، يوافق القرآن والسنة، ويلتزم بالشرع.
يجب أن يكون الدعاء:
1. عنواناً معبراً (title).
2. نصاً عربياً فصيحاً (arabic).
3. ترجمة إنجليزية دقيقة (translation).
4. مصدراً شرعياً عاماً أو سياقاً (source).
يجب ألا تكرر أدعية سابقة.
أعد النتيجة بصيغة JSON فقط:
{
  "title": "...",
  "arabic": "...",
  "translation": "...",
  "source": "..."
}`;

  const response = await callAIWithFailover(provider, [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: "أريد دعاء اليوم الجديد." }
  ], model);

  try {
    const responseText = response.content.trim();
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    const cleanJson = jsonMatch ? jsonMatch[0] : responseText.replace(/```json|```/g, '').trim();
    return JSON.parse(cleanJson);
  } catch (e) {
    console.error("Failed to parse generated dua:", e);
    return {
      title: "دعاء اليوم",
      arabic: "اللهم اجعل هذا اليوم يوماً مباركاً مليئاً بالخير والبركة.",
      translation: "O Allah, make this day a blessed day full of goodness and blessings.",
      source: "دعاء عام"
    };
  }
};

export interface WebSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface ChatFileAttachment {
  id: string;
  storedName: string;
  name: string;
  size: number;
  mimeType: string;
  relativePath: string;
  url: string;
  mode: 'read' | 'edit';
  isText: boolean;
  lineCount?: number;
  textContent?: string;
  truncated?: boolean;
  sha256?: string;
}

export const formatAttachmentSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
};

export const uploadChatFile = (
  file: File,
  mode: 'read' | 'edit' = 'edit',
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<ChatFileAttachment> => {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/files/upload', true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('x-file-name', encodeURIComponent(file.name || 'file.bin'));
    xhr.setRequestHeader('x-file-mime', file.type || 'application/octet-stream');
    xhr.setRequestHeader('x-file-mode', mode);

    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        reject(new Error('تم إلغاء رفع الملف'));
        return;
      }
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && parsed?.ok) {
          onProgress?.(100);
          resolve({
            id: parsed.id,
            storedName: parsed.storedName,
            name: parsed.name || file.name,
            size: Number(parsed.size ?? file.size),
            mimeType: parsed.mimeType || file.type || 'application/octet-stream',
            relativePath: parsed.relativePath,
            url: parsed.url,
            mode: parsed.mode === 'read' ? 'read' : 'edit',
            isText: Boolean(parsed.isText),
            lineCount: parsed.lineCount,
            textContent: parsed.textContent,
            truncated: Boolean(parsed.truncated),
            sha256: parsed.sha256,
          });
          return;
        }
        reject(new Error(parsed?.error || `فشل رفع الملف (${xhr.status})`));
      } catch {
        reject(new Error(`استجابة غير متوقعة أثناء رفع الملف (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('تعذر الاتصال بالخادم أثناء رفع الملف'));
    xhr.onabort = () => reject(new Error('تم إلغاء رفع الملف'));
    xhr.send(file);
  });
};

export const formatMessageWithAttachments = (msg: AIMessage): string => {
  const base = msg.content || '';
  const atts = msg.attachments;
  if (!Array.isArray(atts) || atts.length === 0) return base;

  const blocks = atts.map((att, idx) => {
    const modeLabel =
      att.mode === 'read'
        ? 'وضع القراءة والتحليل فقط (Read & Analyze)'
        : 'وضع القراءة والتعديل والحفظ (Read, Edit & Save)';
    const header = [
      `[${idx + 1}] اسم الملف: ${att.name}`,
      `النوع: ${att.mimeType} | الحجم: ${formatAttachmentSize(att.size)} (${att.size} بايت)`,
      `مسار مساحة العمل: ${att.relativePath}`,
      `رابط الوصول/التحميل: ${att.url}`,
      `الوضع المطلوب: ${modeLabel}`,
    ].join('\n');

    if (att.isText && typeof att.textContent === 'string' && att.textContent.length > 0) {
      const truncNote = att.truncated
        ? `\n[ملاحظة: الملف كبير الحجم؛ عُرض الجزء الأول فقط هنا، ويمكنك قراءة الباقي وتعديله مباشرة عبر مسار مساحة العمل ${att.relativePath}]`
        : '';
      return `${header}\nمحتوى الملف (${att.lineCount || '?'} سطر):\n\`\`\`\n${att.textContent}\n\`\`\`${truncNote}`;
    }

    return `${header}\n[ملف وسائط أو ثنائي محفوظ على الخادم في ${att.relativePath}؛ استخدم أدوات مساحة العمل لفحصه أو تعديله أو إنشاء نسخة معدّلة].`;
  });

  return `${base}\n\n=== الملفات المرفقة ===\n${blocks.join('\n\n')}`;
};

export type AIMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  thinking?: string;
  sources?: WebSource[];
  searchQueries?: string[];
  parts?: OpenCodeStreamPart[];
  sessionUrl?: string;
  agent?: string;
  attachments?: ChatFileAttachment[];
};

export interface OpenCodeStreamPart {
  id: string;
  type: 'text' | 'reasoning' | 'tool' | 'step-start' | 'step-finish' | 'subtask';
  text?: string;
  tool?: string;
  callID?: string;
  state?: {
    status: 'pending' | 'running' | 'completed' | 'error';
    input?: any;
    output?: string;
    error?: string;
    title?: string;
    startedAt?: number;
    endedAt?: number;
  };
  agent?: string;
  description?: string;
}

export interface OpenCodeTodoItem {
  id: string;
  content: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  priority?: 'low' | 'medium' | 'high';
}

export interface AIResponse {
  content: string;
  model: string;
  thinking?: string;
  sources?: WebSource[];
  searchQueries?: string[];
  sessionId?: string;
  sessionUrl?: string;
  serverUrl?: string;
  agent?: string;
  parts?: OpenCodeStreamPart[];
  todos?: OpenCodeTodoItem[];
}

export interface OpenCodeStreamMeta {
  taskId?: string;
  thinking?: string;
  sources?: WebSource[];
  searchQueries?: string[];
  model?: string;
  sessionId?: string;
  sessionUrl?: string;
  serverUrl?: string;
  serverMode?: string;
  agent?: string;
  part?: OpenCodeStreamPart;
  todos?: OpenCodeTodoItem[];
  permission?: any;
}

export type AIConfig = {
  responseMimeType?: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  enableWebSearch?: boolean;
  enableDeepThinking?: boolean;
  allowProviderFallback?: boolean;
  disableAutoFallback?: boolean;
  sessionId?: string;
  agent?: string;
  enableTools?: boolean;
  enableDeviceAccess?: boolean;
  abortOnDisconnect?: boolean;
  signal?: AbortSignal;
  onChunk?: (chunk: string) => void;
  onMeta?: (meta: OpenCodeStreamMeta) => void;
};

export function getPreferredCompanionProviderAndModel(): { provider: AIProviderKey; model: string } {
  try {
    const savedProv = safeLocalStorageGet('midad_active_provider') as AIProviderKey;
    if (savedProv && AI_PROVIDERS[savedProv]) {
      const savedModel = getSavedProviderModel(savedProv, 'midad');
      return { provider: savedProv, model: savedModel };
    }
  } catch {}
  return { provider: 'gemini', model: getPreferredGeminiModel() };
}

const BASE_SYSTEM_INSTRUCTION = `
تعليمات هامة للنموذج:
1. تجنب التكرار: لا تكرر المعلومات التي سبق ذكرها في المحادثة أو ضمن نفس الإجابة.
2. العمق والتفصيل: استخدم خوارزميات متقدمة لتقديم شروحات معمقة ومفصلة وشاملة. تجاوز الإجابات السطحية.
3. الحفاظ على السياق: حافظ دائماً على سياق المحادثة كاملاً، حتى لو تغير النموذج. ابنِ على النقاط السابقة.
4. الدقة والضبط: قدم أوصافاً ومعلومات دقيقة ومضبوطة في جميع الأوقات.
5. الأسلوب الروحاني والعلمي: حافظ على أسلوب محترم وروحاني وعلمي يليق بتطبيق قرآني.
`;

const getApiKey = (provider: AIProviderKey): string => {
  if (provider === 'gemini') {
    const userGeminiKey = safeLocalStorageGet('gemini_api_key') || '';
    if (userGeminiKey && !['undefined', 'null', 'MY_GEMINI_API_KEY'].includes(userGeminiKey) && !userGeminiKey.startsWith('YOUR_')) {
      return userGeminiKey.trim();
    }
    return '';
  }
  const providerConfig = AI_PROVIDERS[provider] as any;
  if (!providerConfig?.keyName) return '';
  const localKey = safeLocalStorageGet(providerConfig.keyName) || '';
  if (localKey && !['undefined', 'null', 'MY_GEMINI_API_KEY'].includes(localKey) && !localKey.startsWith('YOUR_')) {
    return localKey.trim();
  }
  return '';
};

const extractThinkTags = (rawText: string): { content: string; thinking?: string } => {
  if (!rawText) return { content: '' };
  const match = rawText.match(/<think>([\s\S]*?)<\/think>/i);
  if (!match) return { content: rawText };
  const thinking = match[1].trim();
  const content = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return { content, thinking: thinking || undefined };
};

const injectSystemInstructions = (messages: AIMessage[], enableDeviceAccess?: boolean): AIMessage[] => {
  const fullSys = enableDeviceAccess
    ? `${BASE_SYSTEM_INSTRUCTION}\n\n${DEVICE_ACCESS_SYSTEM_INSTRUCTION}`
    : BASE_SYSTEM_INSTRUCTION;

  const enhancedMessages = messages.map((m) =>
    m.role === 'system' ? { ...m, content: `${fullSys}\n\n${m.content}` } : m
  );

  if (!enhancedMessages.some((m) => m.role === 'system')) {
    enhancedMessages.unshift({ role: 'system', content: fullSys });
  }
  return enhancedMessages;
};

const runProviderFailoverOnce = async (
  preferredProvider: AIProviderKey,
  messages: AIMessage[],
  customModel?: string,
  config?: AIConfig
): Promise<AIResponse> => {
  if (!preferredProvider || !AI_PROVIDERS[preferredProvider]) {
    preferredProvider = 'gemini';
  }

  const enhancedMessages = injectSystemInstructions(messages, config?.enableDeviceAccess);
  const providers: AIProviderKey[] = [preferredProvider];
  
  if (preferredProvider !== 'opencode' && (config?.allowProviderFallback !== false || preferredProvider === 'gemini')) {
    const fallbackList: AIProviderKey[] = ['gemini', 'opencode', 'pollinations_text', 'routeway', 'openrouter', 'groq', 'mistral', 'deepseek', 'huggingface'];
    for (const p of fallbackList) {
      if (!providers.includes(p)) {
        providers.push(p);
      }
    }
  }
  
  let lastError: any = null;
  const MAX_RETRIES_PER_PROVIDER = 2;

  for (const provider of providers) {
    for (let attempt = 0; attempt < MAX_RETRIES_PER_PROVIDER; attempt++) {
      try {
        const modelToUse = provider === preferredProvider ? customModel : undefined;
        const result = await callAI(provider, enhancedMessages, modelToUse, config);
        return result;
      } catch (error: any) {
        const msg = error?.message || '';
        console.warn(`Provider ${provider} attempt ${attempt + 1} failed:`, msg);
        lastError = error;

        if (
          msg.includes('401') ||
          msg.includes('402') ||
          msg.includes('403') ||
          msg.includes('404') ||
          msg.includes('FreeUsageLimitError') ||
          msg.includes('Free usage limit') ||
          msg.includes('missing') ||
          msg.includes('مفقود')
        ) {
          break;
        }
        
        if (msg.includes('429')) {
          if (provider === 'opencode') {
            break;
          }
          if (attempt < MAX_RETRIES_PER_PROVIDER - 1) {
            const backoff = 1200 + Math.random() * 600;
            await new Promise(resolve => setTimeout(resolve, backoff));
            continue;
          }
          break;
        }

        if (attempt < MAX_RETRIES_PER_PROVIDER - 1) {
          await new Promise(resolve => setTimeout(resolve, 600));
        }
      }
    }
  }
  
  throw lastError || new Error("فشل الاتصال بالنموذج المطلوب.");
};

export const callAIWithFailover = async (
  preferredProvider: AIProviderKey,
  messages: AIMessage[],
  customModel?: string,
  config?: AIConfig
): Promise<AIResponse> => {
  let workingMsgs = [...messages];
  let lastRes = await runProviderFailoverOnce(preferredProvider, workingMsgs, customModel, config);

  if (!config?.enableDeviceAccess) {
    return lastRes;
  }

  const providerLabel = AI_PROVIDERS[preferredProvider]?.name || preferredProvider;
  for (let step = 0; step < 6; step++) {
    const deviceCalls = extractDeviceActionCalls(lastRes.content);
    if (deviceCalls.length === 0 || config?.signal?.aborted) break;

    const resultsText: string[] = [];
    for (const dc of deviceCalls) {
      const partId = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      config?.onMeta?.({
        part: {
          id: partId,
          type: 'tool',
          tool: dc.action,
          state: { status: 'running', title: `طلب إذن الوصول إلى الجهاز: ${dc.action}`, input: dc.args },
        },
      });
      const devOutcome = await requestAndExecuteDeviceAction({
        providerName: providerLabel,
        modelName: lastRes.model || customModel,
        sessionID: config?.sessionId,
        action: dc.action,
        args: dc.args,
        reason: dc.reason,
        signal: config?.signal,
      });
      config?.onMeta?.({
        part: {
          id: partId,
          type: 'tool',
          tool: dc.action,
          state: {
            status: devOutcome.denied ? 'error' : 'completed',
            title: devOutcome.denied ? `تم رفض الإذن (${dc.action})` : `تم التنفيذ على الجهاز (${dc.action})`,
            output: devOutcome.output,
          },
        },
      });
      resultsText.push(`[نتيجة ${dc.action}]:\n${devOutcome.output}`);
    }

    workingMsgs = [
      ...workingMsgs,
      { role: 'assistant', content: lastRes.content },
      {
        role: 'user',
        content: `نتائج أدوات جهاز المستخدم بعد قراره:\n\n${resultsText.join('\n\n')}\n\nأكمل الإجابة للمستخدم بناءً على هذه النتائج دون تكرار [[DEVICE_ACTION]] إلا إذا احتجت لخطوة أخرى ضرورية.`,
      },
    ];
    lastRes = await runProviderFailoverOnce(preferredProvider, workingMsgs, customModel, config);
  }

  return {
    ...lastRes,
    content: stripDeviceActionCalls(lastRes.content),
  };
};

export interface AlphaGenomeVariantRequest {
  apiKey?: string;
  interval: string;
  variant: string;
  tissues?: string[];
  outputs?: string[];
  model?: string;
}

export interface AlphaGenomeVariantResponse {
  endpointUsed: string;
  payload: Record<string, any>;
  prediction: any;
}

export const predictAlphaGenomeVariant = async (
  req: AlphaGenomeVariantRequest
): Promise<AlphaGenomeVariantResponse> => {
  const key = req.apiKey ?? getApiKey('alphagenome');
  const response = await fetch('/api/alphagenome/predict_variant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: key,
      interval: req.interval,
      variant: req.variant,
      tissues: req.tissues && req.tissues.length > 0 ? req.tissues : ['UBERON:0001157'],
      outputs: req.outputs && req.outputs.length > 0 ? req.outputs : ['expression'],
      model: req.model || 'alphagenome-2',
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `خطأ من AlphaGenome API (${response.status})`);
  }
  return data;
};

export interface AlphaFoldPredictionResponse {
  endpointUsed: string;
  uniprotId: string;
  entryId: string;
  gene: string;
  organism: string;
  proteinName: string;
  sequenceLength?: number;
  meanPlddt: number;
  confidenceBreakdown?: {
    veryHigh?: number;
    confident?: number;
    low?: number;
    veryLow?: number;
  };
  toolUsed: string;
  modelCreatedDate?: string;
  files: {
    pdbUrl?: string;
    cifUrl?: string;
    bcifUrl?: string;
    paeDocUrl?: string;
    paeImageUrl?: string;
  };
}

export const predictAlphaFoldStructure = async (uniprotOrGene: string): Promise<AlphaFoldPredictionResponse> => {
  const response = await fetch('/api/alphafold/prediction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uniprotId: uniprotOrGene.trim() }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `خطأ من AlphaFold DB (${response.status})`);
  }
  return data;
};

export interface AlphaMissenseHit {
  geneSymbol?: string;
  geneId?: string;
  transcriptId?: string;
  aminoAcids?: string;
  proteinPosition?: number;
  codons?: string;
  impact?: string;
  consequences?: string[];
  amPathogenicity?: number;
  amClass?: string;
  siftPrediction?: string;
  siftScore?: number;
  polyphenPrediction?: string;
  polyphenScore?: number;
}

export interface AlphaMissenseResponse {
  endpointUsed: string;
  variant: string;
  assembly?: string;
  chromosome?: string;
  position?: number;
  alleleString?: string;
  mostSevereConsequence?: string;
  alphaMissenseCount: number;
  predictions: AlphaMissenseHit[];
}

export const predictAlphaMissenseVariant = async (variant: string): Promise<AlphaMissenseResponse> => {
  const response = await fetch('/api/alphamissense/predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant: variant.trim() }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `خطأ من Ensembl VEP + AlphaMissense (${response.status})`);
  }
  return data;
};

export interface VertexMedicalRequest {
  model: string;
  messages: AIMessage[];
  projectId?: string;
  location?: string;
  accessToken?: string;
  enableWebSearch?: boolean;
  enableDeepThinking?: boolean;
}

export const callVertexMedicalModel = async (req: VertexMedicalRequest): Promise<AIResponse & { endpointUsed?: string }> => {
  const savedProject = req.projectId || safeLocalStorageGet('vertex_project_id') || '';
  const savedLocation = req.location || safeLocalStorageGet('vertex_location') || 'us-central1';
  const savedToken = req.accessToken || safeLocalStorageGet('vertex_access_token') || '';

  const response = await fetch('/api/vertex/predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: req.model,
      messages: req.messages,
      projectId: savedProject,
      location: savedLocation,
      accessToken: savedToken,
      enableWebSearch: !!req.enableWebSearch,
      enableDeepThinking: !!req.enableDeepThinking,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `خطأ من Vertex AI (${response.status})`);
  }
  return {
    content: data.content || '',
    model: data.model || req.model,
    thinking: data.thinking,
    sources: data.sources,
    searchQueries: data.searchQueries,
    endpointUsed: data.endpointUsed,
  };
};

export const callAI = async (provider: AIProviderKey, messages: AIMessage[], customModel?: string, config?: AIConfig): Promise<AIResponse> => {
  const providerConfig = AI_PROVIDERS[provider] as any;
  const apiKey = getApiKey(provider);
  const rawModel = customModel || providerConfig.defaultModel;
  const model = provider === 'gemini' ? sanitizeGeminiModel(rawModel, 'text') : rawModel;

  // Use real-time SSE streaming whenever OpenCode is invoked so text, Thought, and Tool stages arrive instantaneously
  if (provider === 'opencode') {
    return callOpenCodeStream(messages, model, config, config?.onChunk, config?.onMeta);
  }

  if (provider === 'deepmind_med') {
    if (model.startsWith('alphagenome')) {
      return callAI('alphagenome', messages, model, config);
    }

    const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const withMedContext = (extraSystem: string): AIMessage[] => {
      const hasSystem = messages.some(m => m.role === 'system');
      if (hasSystem) {
        return messages.map(m =>
          m.role === 'system' ? { ...m, content: `${m.content}\n\n${extraSystem}` } : m
        );
      }
      return [{ role: 'system', content: extraSystem }, ...messages];
    };

    if (model === 'alphafold-db') {
      const uniprotMatch = lastUser.match(/\b([OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})\b/i);
      const geneMatch = lastUser.match(/\b(TP53|BRAF|BRCA1|BRCA2|ABL1|EGFR|INS|APOE|CFTR|HTT|SNCA|ACE2)\b/i);
      const targetProtein = uniprotMatch?.[1] || geneMatch?.[1];

      if (targetProtein) {
        try {
          const af = await predictAlphaFoldStructure(targetProtein);
          const afSummary = JSON.stringify({
            uniprotId: af.uniprotId,
            entryId: af.entryId,
            gene: af.gene,
            organism: af.organism,
            proteinName: af.proteinName,
            meanPlddt: af.meanPlddt,
            confidenceBreakdown: af.confidenceBreakdown,
            files: af.files,
          }, null, 2);

          if (config?.disableAutoFallback) {
            return {
              content: `🧬 **بيانات AlphaFold DB الحية (${af.entryId})** [تم إيقاف التراجع التلقائي]:\n\`\`\`json\n${afSummary}\n\`\`\`\n- [تنزيل ملف PDB](${af.files.pdbUrl || '#'}) · [تنزيل ملف mmCIF](${af.files.cifUrl || '#'})`,
              model: 'alphafold-db (direct)',
            };
          }

          const companion = getPreferredCompanionProviderAndModel();
          const synth = await callAI(companion.provider, withMedContext(
            `تم استدعاء قاعدة بيانات AlphaFold DB الحية (${af.endpointUsed}).\nبيانات البنية المتوقعة:\n${afSummary}\n` +
            `اشرح دلالات قيمة الثقة (mean pLDDT = ${af.meanPlddt}) وبنية البروتين ووظيفته الحيوية بدقة علمية باللغة العربية.`
          ), companion.model, config);

          return {
            ...synth,
            model: `alphafold-db • ${synth.model}`,
            content: `${synth.content}\n\n---\n\n🧬 **بيانات AlphaFold DB الحية (${af.entryId}):**\n- **UniProt:** \`${af.uniprotId}\` | **الجين:** \`${af.gene}\` | **متوسط pLDDT:** \`${af.meanPlddt}\`\n- [تنزيل ملف PDB](${af.files.pdbUrl || '#'}) · [تنزيل ملف mmCIF](${af.files.cifUrl || '#'})`,
          };
        } catch (err: any) {
          console.warn('AlphaFold DB lookup note:', err?.message || err);
        }
      }
    }

    if (model === 'alphamissense-vep') {
      const coordOrRs = lastUser.match(/(?:chr)?[0-9XYMT]+:\d+:[ACGTN]+>[ACGTN]+|rs\d+|ENST\d+(?:\.\d+)?:c\.[^\s]+/i);
      if (coordOrRs) {
        try {
          const am = await predictAlphaMissenseVariant(coordOrRs[0]);
          const amSummary = JSON.stringify(am.predictions.slice(0, 6), null, 2);

          if (config?.disableAutoFallback) {
            return {
              content: `🧪 **بيانات Ensembl VEP + AlphaMissense الحية** [تم إيقاف التراجع التلقائي]:\n\`\`\`json\n${amSummary}\n\`\`\``,
              model: 'alphamissense-vep (direct)',
            };
          }

          const companion = getPreferredCompanionProviderAndModel();
          const synth = await callAI(companion.provider, withMedContext(
            `تم استعلام Ensembl VEP + AlphaMissense الحي (${am.endpointUsed}).\n` +
            `التصنيف الأشد: ${am.mostSevereConsequence}\nنتائج AlphaMissense:\n${amSummary}\n` +
            `حلل درجة الضراوة (am_pathogenicity) والتصنيف (am_class) والأهمية السريرية باللغة العربية.`
          ), companion.model, config);

          return {
            ...synth,
            model: `alphamissense-vep • ${synth.model}`,
            content: `${synth.content}\n\n---\n\n🧪 **بيانات Ensembl VEP + AlphaMissense الحية:**\n\`\`\`json\n${amSummary}\n\`\`\``,
          };
        } catch (err: any) {
          console.warn('AlphaMissense VEP lookup note:', err?.message || err);
        }
      }
    }

    // MedGemma / TxGemma / MedLM / Med-PaLM 2 / HAI-DEF foundation models
    const hfKey = safeLocalStorageGet('hf_api_key');
    const vertexProject = safeLocalStorageGet('vertex_project_id');
    const vertexToken = safeLocalStorageGet('vertex_access_token');

    if ((model.startsWith('google/medgemma') || model.startsWith('google/txgemma')) && hfKey) {
      try {
        return await callAI('huggingface', messages, model, config);
      } catch (hfErr) {
        console.warn(`HuggingFace direct call for ${model} fell back:`, (hfErr as any)?.message || hfErr);
      }
    }

    if ((model.startsWith('medlm') || model === 'med-palm-2' || model.startsWith('google/medgemma')) && vertexProject && vertexToken) {
      try {
        return await callVertexMedicalModel({
          model,
          messages,
          projectId: vertexProject,
          accessToken: vertexToken,
          enableWebSearch: config?.enableWebSearch,
          enableDeepThinking: config?.enableDeepThinking,
        });
      } catch (vErr) {
        console.warn(`Vertex AI call for ${model} fell back:`, (vErr as any)?.message || vErr);
      }
    }

    const modeGuidance =
      `أنت تجيب ضمن وضع **${model}** من منظومة النماذج الطبية والحيوية لـ Google DeepMind / HAI-DEF.\n` +
      `- قدّم تحليلاً طبياً أو حيوياً علمياً عميقاً وموثقاً، مع التنبيه العلمي المتزن عند الأمور السريرية.\n` +
      `- التزم بالكامل ببحث الويب الحي والتفكير العميق إذا كانا مفعلين.\n` +
      `- ملاحظة تقنية إن احتاج المستخدم: نماذج AlphaFold DB وAlphaMissense VEP متاحة هنا مجاناً بلا مفتاح (عبر إدخال معرف UniProt مثل P00520 أو طفرة مثل chr7:140753336:A>T)، بينما نماذج MedLM/MedGemma المباشرة عبر السحابة تدعم ربط مفتاح Hugging Face أو Google Cloud Vertex AI من الإعدادات أو مختبر DeepMind الطبي.`;

    const companion = getPreferredCompanionProviderAndModel();
    const medReply = await callAI(companion.provider, withMedContext(modeGuidance), companion.model, config);
    return {
      ...medReply,
      model: `${model} • ${medReply.model}`,
    };
  }

  if (provider === 'alphagenome') {
    const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const variantMatch = lastUser.match(/(chr[0-9XYM]+:\d+:[ACGTN]+>[ACGTN]+)/i);
    const intervalMatch = lastUser.match(/(chr[0-9XYM]+:\d+-\d+)/i);
    const tissueMatches = lastUser.match(/UBERON:\d+(?:_CL:\d+)?/gi) || ['UBERON:0001157'];

    const withAlphaGenomeContext = (extraSystem: string): AIMessage[] => {
      const hasSystem = messages.some(m => m.role === 'system');
      if (hasSystem) {
        return messages.map(m =>
          m.role === 'system' ? { ...m, content: `${m.content}\n\n${extraSystem}` } : m
        );
      }
      return [{ role: 'system', content: extraSystem }, ...messages];
    };

    if (variantMatch || intervalMatch) {
      const variantStr = variantMatch ? variantMatch[1] : 'chr2:219243701:C>T';
      let intervalStr = intervalMatch ? intervalMatch[1] : '';
      if (!intervalStr && variantMatch) {
        const [chr, posStr] = variantStr.split(':');
        const pos = Number(posStr) || 219243701;
        const start = Math.max(0, pos - 524288);
        intervalStr = `${chr}:${start}-${start + 1048576}`;
      }

      try {
        const agRes = await predictAlphaGenomeVariant({
          apiKey,
          interval: intervalStr,
          variant: variantStr,
          tissues: tissueMatches,
          outputs: ['expression'],
          model,
        });

        const predictionJson = JSON.stringify(agRes.prediction, null, 2);
        if (config?.disableAutoFallback) {
          return {
            content: `🧬 **بيانات توقع AlphaGenome الحية (${agRes.endpointUsed})** [تم إيقاف التراجع التلقائي]:\n\`\`\`json\n${predictionJson}\n\`\`\``,
            model: `${model} (direct)`,
          };
        }

        const synthesisMessages = withAlphaGenomeContext(
          `تم تنفيذ استدعاء فعلي لنموذج Google DeepMind AlphaGenome (${model}) عبر ${agRes.endpointUsed}.\n` +
          `النطاق: ${intervalStr} | المتغير: ${variantStr} | الأنسجة: ${tissueMatches.join(', ')}.\n` +
          `نتائج التوقع الخام:\n${predictionJson.slice(0, 6000)}\n\n` +
          `اشرح هذه النتائج الجينية بدقة علمية واضحة باللغة العربية، مع إبراز التأثير المتوقع على التعبير الجيني.`
        );

        const companion = getPreferredCompanionProviderAndModel();
        try {
          const explanation = await callAI(companion.provider, synthesisMessages, companion.model, config);
          return {
            content: `${explanation.content}\n\n---\n\n🧬 **بيانات توقع AlphaGenome الحية (${agRes.endpointUsed}):**\n\`\`\`json\n${predictionJson}\n\`\`\``,
            model: `${model} • ${explanation.model}`,
            thinking: explanation.thinking,
            sources: explanation.sources,
            searchQueries: explanation.searchQueries,
          };
        } catch {
          return {
            model,
            content: `🧬 **نتيجة توقع AlphaGenome (${agRes.endpointUsed})**\n\n- **النطاق (Interval):** \`${intervalStr}\`\n- **المتغير (Variant):** \`${variantStr}\`\n- **الأنسجة:** \`${tissueMatches.join(', ')}\`\n\n\`\`\`json\n${predictionJson}\n\`\`\``,
          };
        }
      } catch (agErr: any) {
        const errMsg = agErr?.message || 'تعذر الوصول إلى خادم AlphaGenome المباشر';
        if (config?.disableAutoFallback) {
          return {
            content: `تعذر الوصول المباشر لخادم AlphaGenome (${errMsg}) ولم يتم تفعيل التراجع التلقائي.\nالمتغير: ${variantStr}`,
            model: `${model} (error)`,
          };
        }
        const fallbackMessages = withAlphaGenomeContext(
          `المستخدم اختار نموذج Google DeepMind AlphaGenome (${model}) وطلب تحليل المتغير الجيني ${variantStr} في النطاق ${intervalStr} للأنسجة ${tissueMatches.join(', ')}.\n` +
          `ملاحظة تقنية: تعذر إتمام استدعاء REST المباشر للسبب التالي: (${errMsg}).\n` +
          `أجب عن سؤال المستخدم علمياً وبعمق، وأرفق له تنبيهاً موجزاً بأنه يمكنه إدخال مفتاح ALPHAGENOME_API_KEY في الإعدادات أو زر مختبر الجينوم (DNA) لتفعيل التوقع الرقمي الحي، مع كود Python SDK جاهز لهذه الإحداثيات.`
        );
        const companion = getPreferredCompanionProviderAndModel();
        const aiReply = await callAI(companion.provider, fallbackMessages, companion.model, config);
        return {
          ...aiReply,
          model: `${model} (${aiReply.model})`,
        };
      }
    }

    // Conversational / natural-language prompt when alphagenome-* is selected
    const conversationalMessages = withAlphaGenomeContext(
      `أنت تعمل حالياً ضمن وضع **Google DeepMind AlphaGenome (${model})** داخل التطبيق.\n` +
      `- أجب عن سؤال المستخدم مباشرة وبشكل شامل ومعمق (سواء كان سؤالاً في علم الجينوم والـ DNA والتأمل في خلق الله، أو في التفسير والقرآن والعلوم).\n` +
      `- التزم بكل تعليمات التفكير العميق وبحث الويب الحية إن كانت مفعلة.\n` +
      `- فقط إذا طلب المستخدم توقع متغير جيني رقمي محدد ولم يكتب إحداثيات VCF، أضف في نهاية إجابتك سطراً واحداً قصيراً يوضح صيغة الإحداثيات (مثال: \`chr2:219243701:C>T\`) أو زر مختبر AlphaGenome (أيقونة DNA).`
    );

    const companion = getPreferredCompanionProviderAndModel();
    const conversationalReply = await callAI(companion.provider, conversationalMessages, companion.model, config);
    return {
      ...conversationalReply,
      model: `${model} • ${conversationalReply.model}`,
    };
  }

  if (provider === 'gemini') {
    const apiKey = getApiKey('gemini');
    const response = await fetch('/api/gemini/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, model, messages, config })
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || response.statusText || "Gemini text generation failed.");
    }
    const text = await response.text();
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Invalid JSON in Gemini text (${response.status}): ${text.substring(0, 100)}`);
    }
    if (!data.content && data.error) {
      throw new Error(data.error);
    }
    return {
      content: data.content || "",
      model: data.model || model,
      thinking: data.thinking || undefined,
      sources: Array.isArray(data.sources) && data.sources.length > 0 ? data.sources : undefined,
      searchQueries: Array.isArray(data.searchQueries) && data.searchQueries.length > 0 ? data.searchQueries : undefined,
    };
  }

  const systemMessages = messages.filter(m => m.role === 'system');
  const otherMessages = messages.filter(m => m.role !== 'system');

  if (otherMessages.length === 0) {
    otherMessages.push({ role: 'user', content: 'مرحباً' });
  }

  const finalMessages: Array<{ role: string; content: string }> = [];
  const combinedSystemContent = systemMessages.map(m => m.content).join('\n\n');

  if (provider === 'routeway') {
    if (otherMessages.length > 0 && combinedSystemContent) {
      finalMessages.push({
        role: otherMessages[0].role,
        content: `${combinedSystemContent}\n\n${formatMessageWithAttachments(otherMessages[0])}`
      });
      finalMessages.push(...otherMessages.slice(1).map(m => ({
        role: m.role,
        content: formatMessageWithAttachments(m)
      })));
    } else {
      finalMessages.push(...otherMessages.map(m => ({
        role: m.role,
        content: formatMessageWithAttachments(m)
      })));
    }
  } else {
    if (combinedSystemContent) {
      finalMessages.push({
        role: 'system',
        content: combinedSystemContent
      });
    }
    finalMessages.push(...otherMessages.map(m => ({
      role: m.role,
      content: formatMessageWithAttachments(m)
    })));
  }

  const requestBody: Record<string, any> = {
    model,
    messages: finalMessages,
    response_format: config?.responseMimeType === 'application/json' ? { type: 'json_object' } : undefined,
    temperature: config?.temperature,
    ...(config?.maxOutputTokens && config.maxOutputTokens > 0 ? { max_tokens: config.maxOutputTokens } : {}),
    enableWebSearch: !!config?.enableWebSearch,
    enableDeepThinking: !!config?.enableDeepThinking,
  };
  requestBody.baseURL = providerConfig.baseURL;
  requestBody.apiKey = apiKey;

  const response = await fetch(`/api/proxy/${provider}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "Unknown error");
    const trimmedErr = errorText.trim();
    let message = /^<(?:!doctype|html|head|body)\b/i.test(trimmedErr)
      ? `استجاب الخادم بصفحة ويب (HTML ${response.status}) بدلاً من بيانات JSON.`
      : errorText;
    try {
      const errorData = JSON.parse(errorText);
      message = errorData.error?.message || errorData.error || errorData.message || errorText;
    } catch {
      // Not JSON
    }
    throw new Error(`خطأ من المزود ${providerConfig.name} (${response.status}): ${message}`);
  }

  const data = await parseJsonResponseSafe<any>(response, providerConfig.name);

  if (data.error) {
    throw new Error(`خطأ من المزود ${providerConfig.name}: ${data.error.message || JSON.stringify(data.error)}`);
  }

  if (!data.choices || data.choices.length === 0) {
    throw new Error(`استجابة غير متوقعة من المزود ${providerConfig.name}: لم يتم العثور على خيارات (choices).`);
  }

  const rawContent = data.choices[0].message?.content;
  if (rawContent === undefined || rawContent === null) {
    throw new Error(`استجابة غير متوقعة من المزود ${providerConfig.name}: محتوى الرسالة فارغ.`);
  }

  const nativeReasoning = typeof data.choices[0].message?.reasoning_content === 'string'
    ? data.choices[0].message.reasoning_content.trim()
    : typeof data.choices[0].message?.reasoning === 'string'
      ? data.choices[0].message.reasoning.trim()
      : '';
  const { content, thinking: tagThinking } = extractThinkTags(String(rawContent));
  const midadMeta = data._midadMeta || {};
  const combinedThinking = (midadMeta.thinking || nativeReasoning || tagThinking || '').trim();

  return {
    content: content || String(rawContent),
    model: data.model || model,
    thinking: combinedThinking || undefined,
    sources: Array.isArray(midadMeta.sources) && midadMeta.sources.length > 0 ? midadMeta.sources : undefined,
    searchQueries: Array.isArray(midadMeta.searchQueries) && midadMeta.searchQueries.length > 0 ? midadMeta.searchQueries : undefined,
  };
};

export const callOpenCodeStream = async (
  messages: AIMessage[],
  customModel?: string,
  config?: AIConfig,
  onChunk?: (chunk: string) => void,
  onMeta?: (meta: OpenCodeStreamMeta) => void
): Promise<AIResponse> => {
  const model = (customModel || AI_PROVIDERS.opencode.defaultModel).replace(/^opencode\//i, '');
  const enrichedMessages = messages.map((m) =>
    m.attachments && m.attachments.length > 0
      ? { ...m, content: formatMessageWithAttachments(m) }
      : m
  );
  const payload = JSON.stringify({
    sessionId: config?.sessionId,
    agent: config?.agent,
    model,
    messages: enrichedMessages,
    temperature: config?.temperature,
    ...(config?.maxOutputTokens && config.maxOutputTokens > 0 ? { max_tokens: config.maxOutputTokens } : {}),
    enableWebSearch: !!config?.enableWebSearch,
    enableDeepThinking: !!config?.enableDeepThinking,
    enableTools: config?.enableTools !== false,
    ...(config?.abortOnDisconnect === true ? { abortOnDisconnect: true } : {}),
  });

  const doPostStream = () =>
    fetch('/api/opencode/stream', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      signal: config?.signal,
      body: payload,
    });

  let response = await doPostStream();

  // Recover transparently if proxy/auth cookie redirect converted POST -> GET or returned HTML check page
  if (
    !response.ok &&
    (response.redirected || response.status === 404 || response.status === 405 || response.status === 409 || response.status === 302)
  ) {
    await fetch('/api/opencode/server/status', { credentials: 'include', cache: 'no-store' }).catch(() => null);
    response = await doPostStream();
  }

  if (!response.ok) {
    const rawErr = await response.text().catch(() => '');
    let errMsg = `خطأ من OpenCode (${response.status})`;
    if (/^<(?:!doctype|html)/i.test(rawErr.trim())) {
      await fetch('/api/opencode/server/status', { credentials: 'include', cache: 'no-store' }).catch(() => null);
      const retryResp = await doPostStream();
      if (retryResp.ok) {
        response = retryResp;
      } else {
        errMsg = `استجاب الخادم بصفحة HTML (${retryResp.status}) بدلاً من بث OpenCode.`;
        throw new Error(errMsg);
      }
    } else {
      try {
        const parsed = JSON.parse(rawErr);
        errMsg = parsed?.error?.message || parsed?.error || parsed?.message || errMsg;
      } catch {
        if (rawErr.trim()) errMsg = rawErr.trim().slice(0, 220);
      }
      throw new Error(errMsg);
    }
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('تعذر فتح قناة البث المباشر (SSE) مع OpenCode.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';
  let fullThinking = '';
  let collectedSources: WebSource[] | undefined;
  let collectedQueries: string[] | undefined;
  let finalModel = `opencode/${model}`;
  let sessionId = config?.sessionId;
  let sessionUrl: string | undefined;
  let serverUrl: string | undefined;
  let activeAgent = config?.agent;
  const parts: OpenCodeStreamPart[] = [];
  let todos: OpenCodeTodoItem[] | undefined;
  let activeTaskId: string | undefined;
  let receivedDone = false;
  let streamReadErr: any = null;

  const processEventFrame = (ev: any) => {
    if (ev.type === 'meta') {
      activeTaskId = ev.taskId || activeTaskId;
      sessionId = ev.sessionId || sessionId;
      sessionUrl = ev.sessionUrl || sessionUrl;
      serverUrl = ev.serverUrl || serverUrl;
      activeAgent = ev.agent || activeAgent;
      finalModel = ev.model || finalModel;
      onMeta?.({
        taskId: activeTaskId,
        sessionId,
        sessionUrl,
        serverUrl,
        serverMode: ev.serverMode,
        agent: activeAgent,
        model: finalModel,
      });
    } else if (ev.type === 'thinkingDelta') {
      fullThinking = typeof ev.thinking === 'string' ? ev.thinking : fullThinking + (ev.delta || '');
      onMeta?.({ thinking: fullThinking, model: finalModel, sessionId, sessionUrl, agent: activeAgent });
    } else if (ev.type === 'text' && typeof ev.text === 'string') {
      fullContent += ev.text;
      onChunk?.(ev.text);
    } else if (ev.type === 'sources') {
      if (Array.isArray(ev.sources) && ev.sources.length > 0) collectedSources = ev.sources;
      if (Array.isArray(ev.searchQueries) && ev.searchQueries.length > 0) collectedQueries = ev.searchQueries;
      onMeta?.({ sources: collectedSources, searchQueries: collectedQueries, model: finalModel });
    } else if (ev.type === 'event') {
      if (ev.part) {
        const existingIdx = parts.findIndex((p) => p.id === ev.part.id);
        if (existingIdx >= 0) parts[existingIdx] = ev.part;
        else parts.push(ev.part);
        onMeta?.({ part: ev.part, model: finalModel, sessionId, sessionUrl, agent: activeAgent });
      }
      if (Array.isArray(ev.todos)) {
        todos = ev.todos;
        onMeta?.({ todos, model: finalModel, sessionId, sessionUrl, agent: activeAgent });
      }
      if (ev.permission) {
        onMeta?.({ permission: ev.permission, model: finalModel, sessionId, sessionUrl, agent: activeAgent });
      }
    } else if (ev.type === 'error') {
      throw new Error(ev.message || 'تعذر الحصول على رد من OpenCode.');
    } else if (ev.type === 'done') {
      receivedDone = true;
      fullContent = typeof ev.content === 'string' && ev.content ? ev.content : fullContent;
      fullThinking = typeof ev.thinking === 'string' && ev.thinking ? ev.thinking : fullThinking;
      finalModel = ev.model || finalModel;
      sessionId = ev.sessionId || sessionId;
      sessionUrl = ev.sessionUrl || sessionUrl;
      serverUrl = ev.serverUrl || serverUrl;
      activeAgent = ev.agent || activeAgent;
      if (Array.isArray(ev.sources) && ev.sources.length > 0) collectedSources = ev.sources;
      if (Array.isArray(ev.searchQueries) && ev.searchQueries.length > 0) collectedQueries = ev.searchQueries;
      if (Array.isArray(ev.todos)) todos = ev.todos;
      if (Array.isArray(ev.parts) && ev.parts.length > 0) {
        for (const p of ev.parts) {
          const existingIdx = parts.findIndex((x) => x.id === p.id);
          if (existingIdx >= 0) parts[existingIdx] = p;
          else parts.push(p);
        }
      }
      onMeta?.({
        taskId: activeTaskId,
        thinking: fullThinking || undefined,
        sources: collectedSources,
        searchQueries: collectedQueries,
        model: finalModel,
        sessionId,
        sessionUrl,
        serverUrl,
        agent: activeAgent,
        todos,
      });
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIndex: number;
      while ((sepIndex = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, sepIndex);
        buffer = buffer.slice(sepIndex + 2);
        const dataLine = frame
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .join('\n');
        if (!dataLine || dataLine === '[DONE]') continue;

        let ev: any;
        try {
          ev = JSON.parse(dataLine);
        } catch {
          continue;
        }
        processEventFrame(ev);
      }
    }
  } catch (err: any) {
    streamReadErr = err;
    if (config?.signal?.aborted) {
      throw err;
    }
  }

  // If proxy/network dropped the SSE stream before `done` arrived, seamlessly resume via background task polling
  if (!receivedDone && activeTaskId && !config?.signal?.aborted) {
    let transientMisses = 0;
    while (!config?.signal?.aborted) {
      await new Promise((r) => setTimeout(r, 1500));
      if (config?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      let task: OpenCodeBackgroundTaskItem | null = null;
      try {
        task = await getOpenCodeTask(activeTaskId);
        transientMisses = 0;
      } catch {
        transientMisses++;
        if (transientMisses >= 6) break;
        continue;
      }
      if (!task) break;

      if (typeof task.thinking === 'string' && task.thinking.length > fullThinking.length) {
        fullThinking = task.thinking;
        onMeta?.({ taskId: activeTaskId, thinking: fullThinking, model: finalModel, sessionId, sessionUrl, agent: activeAgent });
      }
      if (Array.isArray(task.parts)) {
        for (const tp of task.parts) {
          const existingIdx = parts.findIndex((p) => p.id === tp.id);
          const changed = existingIdx < 0 || JSON.stringify(parts[existingIdx]) !== JSON.stringify(tp);
          if (changed) {
            if (existingIdx >= 0) parts[existingIdx] = tp;
            else parts.push(tp);
            onMeta?.({ taskId: activeTaskId, part: tp, model: finalModel, sessionId, sessionUrl, agent: activeAgent });
          }
        }
      }
      if (typeof task.content === 'string' && task.content.length > fullContent.length) {
        const delta = task.content.slice(fullContent.length);
        fullContent = task.content;
        onChunk?.(delta);
      }

      if (task.status === 'completed') {
        receivedDone = true;
        if (Array.isArray(task.sources) && task.sources.length > 0) collectedSources = task.sources;
        if (Array.isArray(task.searchQueries) && task.searchQueries.length > 0) collectedQueries = task.searchQueries;
        onMeta?.({
          taskId: activeTaskId,
          thinking: fullThinking || undefined,
          sources: collectedSources,
          searchQueries: collectedQueries,
          model: task.model || finalModel,
          sessionId,
          sessionUrl,
          serverUrl,
          agent: task.agent || activeAgent,
          todos,
        });
        break;
      }
      if (task.status === 'error' || task.status === 'cancelled') {
        throw new Error(task.error || 'تم إيقاف المهمة أو تعذر إتمامها.');
      }
    }
  }

  if (streamReadErr && !receivedDone) {
    throw streamReadErr;
  }

  return {
    content: fullContent,
    model: finalModel,
    thinking: fullThinking || undefined,
    sources: collectedSources,
    searchQueries: collectedQueries,
    sessionId,
    sessionUrl,
    serverUrl,
    agent: activeAgent,
    parts: parts.length > 0 ? parts : undefined,
    todos,
  };
};

const callSingleAIStreamTurn = async (
  provider: AIProviderKey,
  messages: AIMessage[],
  customModel?: string,
  config?: AIConfig,
  onChunk?: (chunk: string) => void,
  onMeta?: (meta: OpenCodeStreamMeta) => void
): Promise<AIResponse> => {
  if (provider === 'opencode') {
    return callOpenCodeStream(messages, customModel, config, onChunk, onMeta);
  }
  if (provider !== 'gemini') {
    const result = await callAI(provider, messages, customModel, config);
    if (onMeta && (result.thinking || result.sources || result.searchQueries || result.model)) {
      onMeta({
        thinking: result.thinking,
        sources: result.sources,
        searchQueries: result.searchQueries,
        model: result.model,
      });
    }
    if (result.content && onChunk) {
      const visible = config?.enableDeviceAccess ? stripDeviceActionCalls(result.content) : result.content;
      if (visible) onChunk(visible);
    }
    return result;
  }

  const providerConfig = AI_PROVIDERS.gemini;
  const model = sanitizeGeminiModel(customModel || providerConfig.defaultModel, 'text');

  const apiKey = getApiKey('gemini');
  const response = await fetch('/api/gemini/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: config?.signal,
    body: JSON.stringify({ apiKey, model, messages, config })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || response.statusText || "Failed to connect to stream");
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error("No reader available");

  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';
  let fullThinking = '';
  let collectedSources: WebSource[] | undefined;
  let collectedQueries: string[] | undefined;
  let finalModel = model;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    let newlineIndex;
    while ((newlineIndex = buffer.indexOf('\n\n')) >= 0) {
      const sseMessage = buffer.slice(0, newlineIndex);
      buffer = buffer.slice(newlineIndex + 2);

      if (sseMessage.startsWith('data: ')) {
        const dataStr = sseMessage.slice(6);
        if (dataStr === '[DONE]') {
          return {
            content: fullContent,
            model: finalModel,
            thinking: fullThinking || undefined,
            sources: collectedSources,
            searchQueries: collectedQueries,
          };
        }

        let data: any;
        try {
          data = JSON.parse(dataStr);
        } catch {
          continue;
        }

        if (data.error) {
          throw new Error(data.error);
        }
        if (data.thinking) {
          fullThinking += data.thinking;
          onMeta?.({ thinking: fullThinking });
        }
        if (data.text) {
          fullContent += data.text;
          onChunk?.(data.text);
        }
        if (data.model) {
          finalModel = data.model;
        }
        if (Array.isArray(data.sources) && data.sources.length > 0) {
          collectedSources = data.sources;
          onMeta?.({ sources: collectedSources, searchQueries: collectedQueries, model: finalModel });
        } else if (Array.isArray(data.searchQueries) && data.searchQueries.length > 0) {
          collectedQueries = data.searchQueries;
          onMeta?.({ searchQueries: collectedQueries, model: finalModel });
        }
      }
    }
  }

  return {
    content: fullContent,
    model: finalModel,
    thinking: fullThinking || undefined,
    sources: collectedSources,
    searchQueries: collectedQueries,
  };
};

export const callAIStream = async (
  provider: AIProviderKey,
  messages: AIMessage[],
  customModel?: string,
  config?: AIConfig,
  onChunk?: (chunk: string) => void,
  onMeta?: (meta: OpenCodeStreamMeta) => void
): Promise<AIResponse> => {
  if (!config?.enableDeviceAccess) {
    return callSingleAIStreamTurn(provider, messages, customModel, config, onChunk, onMeta);
  }

  let workingMsgs = injectSystemInstructions(messages, true);
  const providerLabel = AI_PROVIDERS[provider]?.name || provider;
  let combinedVisibleContent = '';
  let lastRes: AIResponse = { content: '', model: customModel || '' };

  const runFilteredTurn = async (msgs: AIMessage[], addSeparator: boolean): Promise<AIResponse> => {
    let pendingTag = '';
    let sentSep = false;
    const emitCleanChunk = (rawChunk: string) => {
      if (!onChunk || !rawChunk) return;
      pendingTag += rawChunk;
      while (pendingTag.length > 0) {
        const startIdx = pendingTag.indexOf('[[DEVICE_ACTION:');
        if (startIdx === -1) {
          const lastBracket = pendingTag.lastIndexOf('[');
          if (
            lastBracket !== -1 &&
            pendingTag.length - lastBracket < 18 &&
            '[[DEVICE_ACTION:'.startsWith(pendingTag.slice(lastBracket))
          ) {
            const safe = pendingTag.slice(0, lastBracket);
            pendingTag = pendingTag.slice(lastBracket);
            if (safe) {
              if (addSeparator && !sentSep) { onChunk('\n\n'); sentSep = true; }
              onChunk(safe);
            }
            return;
          }
          const out = pendingTag;
          pendingTag = '';
          if (out) {
            if (addSeparator && !sentSep) { onChunk('\n\n'); sentSep = true; }
            onChunk(out);
          }
          return;
        }
        if (startIdx > 0) {
          const before = pendingTag.slice(0, startIdx);
          pendingTag = pendingTag.slice(startIdx);
          if (before) {
            if (addSeparator && !sentSep) { onChunk('\n\n'); sentSep = true; }
            onChunk(before);
          }
        }
        const closeIdx = pendingTag.indexOf(']]');
        if (closeIdx === -1) {
          return;
        }
        pendingTag = pendingTag.slice(closeIdx + 2);
      }
    };

    const res = await callSingleAIStreamTurn(provider, msgs, customModel, config, emitCleanChunk, onMeta);
    if (pendingTag && onChunk) {
      const cleanedTail = stripDeviceActionCalls(pendingTag);
      if (cleanedTail) {
        if (addSeparator && !sentSep) { onChunk('\n\n'); sentSep = true; }
        onChunk(cleanedTail);
      }
    }
    return res;
  };

  lastRes = await runFilteredTurn(workingMsgs, false);
  const firstClean = stripDeviceActionCalls(lastRes.content);
  if (firstClean) combinedVisibleContent = firstClean;

  for (let step = 0; step < 6; step++) {
    const deviceCalls = extractDeviceActionCalls(lastRes.content);
    if (deviceCalls.length === 0 || config?.signal?.aborted) break;

    const resultsText: string[] = [];
    for (const dc of deviceCalls) {
      const partId = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      onMeta?.({
        part: {
          id: partId,
          type: 'tool',
          tool: dc.action,
          state: { status: 'running', title: `بانتظار إذن المستخدم: ${dc.action}`, input: dc.args },
        },
        model: lastRes.model,
      });

      const devOutcome = await requestAndExecuteDeviceAction({
        providerName: providerLabel,
        modelName: lastRes.model || customModel,
        sessionID: config?.sessionId,
        action: dc.action,
        args: dc.args,
        reason: dc.reason,
        signal: config?.signal,
      });

      onMeta?.({
        part: {
          id: partId,
          type: 'tool',
          tool: dc.action,
          state: {
            status: devOutcome.denied ? 'error' : 'completed',
            title: devOutcome.denied ? `تم رفض الوصول (${dc.action})` : `تم تنفيذ الإجراء على الجهاز (${dc.action})`,
            output: devOutcome.output,
          },
        },
        model: lastRes.model,
      });

      resultsText.push(`[نتيجة ${dc.action}]:\n${devOutcome.output}`);
    }

    workingMsgs = [
      ...workingMsgs,
      { role: 'assistant', content: lastRes.content },
      {
        role: 'user',
        content: `نتائج أدوات جهاز المستخدم بعد موافقته/قراره:\n\n${resultsText.join('\n\n')}\n\nأكمل الإجابة النهائية للمستخدم الآن باستخدام هذه البيانات الحقيقية دون إعادة كتابة أمر [[DEVICE_ACTION]] إلا لخطوة جديدة ضرورية.`,
      },
    ];

    lastRes = await runFilteredTurn(workingMsgs, Boolean(combinedVisibleContent));
    const stepClean = stripDeviceActionCalls(lastRes.content);
    if (stepClean) {
      combinedVisibleContent = combinedVisibleContent ? `${combinedVisibleContent}\n\n${stepClean}` : stepClean;
    }
  }

  return {
    ...lastRes,
    content: combinedVisibleContent || stripDeviceActionCalls(lastRes.content),
  };
};

function splitTextIntoChunks(text: string, maxLength: number = 500): string[] {
  const chunks: string[] = [];
  let currentChunk = '';

  // Clean the text from markdown formatting that might confuse TTS
  const cleanText = text.replace(/[*_~`#]/g, '');
  
  // Split by sentences or newlines
  const sentences = cleanText.split(/(?<=[.?!؟\n])\s+/);

  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    
    if ((currentChunk + ' ' + sentence).length <= maxLength) {
      currentChunk += (currentChunk ? ' ' : '') + sentence;
    } else {
      if (currentChunk) chunks.push(currentChunk);
      
      // If a single sentence is longer than maxLength, split it by words
      if (sentence.length > maxLength) {
        const words = sentence.split(' ');
        let tempChunk = '';
        for (const word of words) {
          if ((tempChunk + ' ' + word).length <= maxLength) {
            tempChunk += (tempChunk ? ' ' : '') + word;
          } else {
            if (tempChunk) chunks.push(tempChunk);
            tempChunk = word;
          }
        }
        currentChunk = tempChunk;
      } else {
        currentChunk = sentence;
      }
    }
  }
  if (currentChunk) chunks.push(currentChunk);
  
  return chunks;
}

export const generateRecitationStream = async function* (text: string, voiceName: string) {
  const chunks = splitTextIntoChunks(text, 5000);

  const foundVoice = VOICES.find(v => v.id === voiceName);
  const actualVoiceName = foundVoice ? foundVoice.baseVoice : voiceName;

  const selectedTtsModel = sanitizeGeminiModel(safeLocalStorageGet('ai_tts_model'), 'tts');
  let ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
  if (selectedTtsModel) {
    ttsModels = [selectedTtsModel, ...ttsModels.filter(m => m !== selectedTtsModel)];
  }
  let currentModelIndex = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunkText = chunks[i].trim();
    if (!chunkText) continue;
    
    let retries = 4;
    let success = false;
    let delay = 2000;

    while (retries > 0 && !success) {
      try {
        const response = await fetch('/api/gemini/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            model: ttsModels[currentModelIndex], 
            text: chunkText, 
            voiceName: actualVoiceName 
          })
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.error || response.statusText);
        }
        
        const data = await parseJsonResponseSafe<any>(response, 'تلاوة الصوت');
        if (!data.audioData) {
          console.warn(`No audio data received for chunk ${i + 1}`);
          retries--;
          continue;
        }
        
        const audioData = data.audioData;
        const mimeType = data.mimeType || 'audio/wav';
        
        // Decode base64 to binary
        const binaryString = atob(audioData);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let j = 0; j < len; j++) {
          bytes[j] = binaryString.charCodeAt(j);
        }

        // Check if the audio data already has a WAV header (starts with 'RIFF')
        const hasWavHeader = len >= 4 && 
                             bytes[0] === 0x52 && // R
                             bytes[1] === 0x49 && // I
                             bytes[2] === 0x46 && // F
                             bytes[3] === 0x46;   // F

        let finalBase64 = audioData;
        let finalMimeType = mimeType;

        if (!hasWavHeader) {
          // Add WAV header to each chunk so it can be played independently
          const wavHeader = new ArrayBuffer(44);
          const view = new DataView(wavHeader);
          view.setUint32(0, 0x52494646, false); // RIFF
          view.setUint32(4, 36 + len, true); // file length
          view.setUint32(8, 0x57415645, false); // WAVE
          view.setUint32(12, 0x666d7420, false); // fmt 
          view.setUint32(16, 16, true); // format chunk length
          view.setUint16(20, 1, true); // sample format (raw)
          view.setUint16(22, 1, true); // channel count
          view.setUint32(24, 24000, true); // sample rate
          view.setUint32(28, 24000 * 2, true); // byte rate
          view.setUint16(32, 2, true); // block align
          view.setUint16(34, 16, true); // bits per sample
          view.setUint32(36, 0x64617461, false); // data
          view.setUint32(40, len, true); // data chunk length
          
          const combined = new Uint8Array(44 + len);
          combined.set(new Uint8Array(wavHeader), 0);
          combined.set(bytes, 44);
          
          // Convert to base64
          let binary = '';
          const chunkSize = 8192;
          for (let j = 0; j < combined.length; j += chunkSize) {
            binary += String.fromCharCode.apply(null, Array.from(combined.slice(j, j + chunkSize)));
          }
          finalBase64 = btoa(binary);
          finalMimeType = 'audio/wav';
        }

        yield {
          data: finalBase64,
          pcmData: audioData,
          mimeType: finalMimeType,
          chunkIndex: i,
          totalChunks: chunks.length
        };
        
        success = true;
        
        if (i < chunks.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      } catch (error) {
        let errorObj = error;
        try {
          if (typeof error === 'string') {
            errorObj = JSON.parse(error);
          } else if (error instanceof Error) {
            try {
              errorObj = JSON.parse(error.message);
            } catch (e) {}
          }
        } catch (e) {}
        
        errorObj = (errorObj as any).error || errorObj;
        
        const isQuotaExceeded = 
          (errorObj as any).status === 'RESOURCE_EXHAUSTED' || 
          (errorObj as any).code == 429 || 
          (errorObj as any).status == 429 ||
          ((errorObj as any).name === 'ApiError' && (errorObj as any).status == 429);
          
        const errorMessage = (errorObj as any).message || String(error);
        const isHardQuotaLimit = isQuotaExceeded && errorMessage && typeof errorMessage === 'string' && errorMessage.includes('check your plan and billing details');
        const isInvalidModel = (errorObj as any).status === 'INVALID_ARGUMENT' && errorMessage && typeof errorMessage === 'string' && (errorMessage.includes('supports text output') || errorMessage.includes('response modalities: audio'));
        
        // Smart fallback: If quota exceeded, permission denied, or invalid model, switch immediately
        const isPermissionDenied = (errorObj as any).status === 'PERMISSION_DENIED' || (errorObj as any).status == 403;
        if (isQuotaExceeded || isHardQuotaLimit || (errorObj as any).status === 'NOT_FOUND' || isInvalidModel || isPermissionDenied) {
          if (currentModelIndex < ttsModels.length - 1) {
            console.warn(`Model ${ttsModels[currentModelIndex]} failed (${(errorObj as any).status || 'ERROR'}). Switching to next model...`);
            currentModelIndex++;
            retries = 8; // Reset retries for the new model
            continue;
          }
          console.warn(`All models failed or hard quota limit reached on chunk ${i + 1}.`);
          throw new Error("HARD_QUOTA_LIMIT");
        }

        console.error(`Gemini TTS Error on chunk ${i + 1}:`, error);
        
        retries--;
        if (isQuotaExceeded && retries > 0) {
          console.warn(`Quota exceeded, retrying chunk ${i + 1} in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          delay *= 1.5; // Exponential backoff
        } else if (retries > 0) {
          console.log(`Retrying chunk ${i + 1} in 2s...`);
          await new Promise(resolve => setTimeout(resolve, 2000));
        } else {
          console.warn(`Giving up on chunk ${i + 1} after retries.`);
          throw new Error("CHUNK_FAILED");
        }
      }
    }
  }
};

export const generateRecitation = async (text: string, voiceName: string) => {
  const foundVoice = VOICES.find(v => v.id === voiceName);
  const actualVoiceName = foundVoice ? foundVoice.baseVoice : voiceName;

  const chunks = splitTextIntoChunks(text, 5000);

  const selectedTtsModel = sanitizeGeminiModel(safeLocalStorageGet('ai_tts_model'), 'tts');
  let ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
  if (selectedTtsModel) {
    ttsModels = [selectedTtsModel, ...ttsModels.filter(m => m !== selectedTtsModel)];
  }
  let currentModelIndex = 0;

  let combinedPcmBytes = new Uint8Array(0);
  let finalMimeType = 'audio/wav';

  for (let i = 0; i < chunks.length; i++) {
    const chunkText = chunks[i].trim();
    if (!chunkText) continue;
    
    let retries = 4;
    let success = false;
    let delay = 2000;

    while (retries > 0 && !success) {
      try {
        const response = await fetch('/api/gemini/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            model: ttsModels[currentModelIndex], 
            text: chunkText, 
            voiceName: actualVoiceName 
          })
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.error || response.statusText);
        }

        const data = await parseJsonResponseSafe<any>(response, 'تلاوة الصوت');
        if (!data.audioData) {
          console.warn(`No audio data received for chunk ${i + 1}`);
          retries--;
          continue;
        }
        
        const audioData = data.audioData;
        const mimeType = data.mimeType || 'audio/wav';
        
        // Decode base64 to binary
        const binaryString = atob(audioData);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let j = 0; j < len; j++) {
          bytes[j] = binaryString.charCodeAt(j);
        }

        // If it's the first chunk, save the mimeType
        if (i === 0) finalMimeType = mimeType;

        // Check if the audio data already has a WAV header (starts with 'RIFF')
        const hasWavHeader = len >= 44 && 
                             bytes[0] === 0x52 && // R
                             bytes[1] === 0x49 && // I
                             bytes[2] === 0x46 && // F
                             bytes[3] === 0x46;   // F

        // If it has a WAV header, strip the 44-byte header to get raw PCM
        const pcmBytes = hasWavHeader ? bytes.slice(44) : bytes;

        // Append to combined bytes
        const newCombined = new Uint8Array(combinedPcmBytes.length + pcmBytes.length);
        newCombined.set(combinedPcmBytes, 0);
        newCombined.set(pcmBytes, combinedPcmBytes.length);
        combinedPcmBytes = newCombined;
        
        success = true;
        
        // Add a delay between successful chunks to avoid rate limits
        if (i < chunks.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (error) {
        let errorObj = error;
        try {
          if (typeof error === 'string') {
            errorObj = JSON.parse(error);
          } else if (error instanceof Error) {
            try {
              errorObj = JSON.parse(error.message);
            } catch (e) {}
          }
        } catch (e) {}
        
        errorObj = (errorObj as any).error || errorObj;
        
        const isQuotaExceeded = 
          (errorObj as any).status === 'RESOURCE_EXHAUSTED' || 
          (errorObj as any).code == 429 || 
          (errorObj as any).status == 429 ||
          ((errorObj as any).name === 'ApiError' && (errorObj as any).status == 429);
        
        const isInternalError = 
          (errorObj as any).status === 'INTERNAL' || 
          (errorObj as any).code == 500 || 
          (errorObj as any).status == 500;
          
        const errorMessage = (errorObj as any).message || String(error);
        const isHardQuotaLimit = isQuotaExceeded && errorMessage && typeof errorMessage === 'string' && errorMessage.includes('check your plan and billing details');
        const isInvalidModel = (errorObj as any).status === 'INVALID_ARGUMENT' && errorMessage && typeof errorMessage === 'string' && (errorMessage.includes('supports text output') || errorMessage.includes('response modalities: audio'));
        
        const isPermissionDenied = (errorObj as any).status === 'PERMISSION_DENIED' || (errorObj as any).status == 403;
        if (isHardQuotaLimit || (errorObj as any).status === 'NOT_FOUND' || isInvalidModel || isPermissionDenied) {
          if (currentModelIndex < ttsModels.length - 1) {
            console.warn(`Model ${ttsModels[currentModelIndex]} failed (${(errorObj as any).status || 'ERROR'}). Trying next model...`);
            currentModelIndex++;
            retries = 8; // Reset retries for the new model
            continue;
          }
          console.warn(`Hard quota limit reached on chunk ${i + 1}. Falling back immediately.`);
          if (i === 0) return null;
          break;
        }

        console.error(`Gemini TTS Error on chunk ${i + 1}:`, error);
        
        retries--;
        if ((isQuotaExceeded || isInternalError) && retries > 0) {
          console.warn(`${isQuotaExceeded ? 'Quota exceeded' : 'Internal error'}, retrying chunk ${i + 1} in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          delay *= 1.5; // Exponential backoff
        } else if (retries > 0) {
          console.log(`Retrying chunk ${i + 1} in 2s...`);
          await new Promise(resolve => setTimeout(resolve, 2000));
        } else if (isQuotaExceeded && i === 0) {
          return null; // Fail gracefully if first chunk fails due to quota
        } else if (isQuotaExceeded && i > 0) {
          console.warn(`Giving up on chunk ${i + 1} after retries. Returning partial audio.`);
          break; // Break the loop and return what we have so far
        }
      }
    }
    
    // If a chunk failed completely and we broke the loop, stop processing further chunks
    if (!success) {
      break;
    }
  }

  if (combinedPcmBytes.length === 0) {
    return null;
  }

  console.log("AI Recitation generated successfully for all chunks.");

  // Add WAV header to the combined PCM bytes
  let finalAudioData = '';
  if (finalMimeType && typeof finalMimeType === 'string' && (finalMimeType.includes('pcm') || !finalMimeType.includes('mpeg'))) {
    try {
      const len = combinedPcmBytes.length;
      const wavHeader = new ArrayBuffer(44);
      const view = new DataView(wavHeader);
      
      /* RIFF identifier */
      view.setUint32(0, 0x52494646, false);
      /* file length */
      view.setUint32(4, 36 + len, true);
      /* RIFF type */
      view.setUint32(8, 0x57415645, false);
      /* format chunk identifier */
      view.setUint32(12, 0x666d7420, false);
      /* format chunk length */
      view.setUint32(16, 16, true);
      /* sample format (raw) */
      view.setUint16(20, 1, true);
      /* channel count */
      view.setUint16(22, 1, true);
      /* sample rate */
      view.setUint32(24, 24000, true);
      /* byte rate (sample rate * block align) */
      view.setUint32(28, 24000 * 2, true);
      /* block align (channel count * bytes per sample) */
      view.setUint16(32, 2, true);
      /* bits per sample */
      view.setUint16(34, 16, true);
      /* data chunk identifier */
      view.setUint32(36, 0x64617461, false);
      /* data chunk length */
      view.setUint32(40, len, true);
      
      const combined = new Uint8Array(44 + len);
      combined.set(new Uint8Array(wavHeader), 0);
      combined.set(combinedPcmBytes, 44);
      
      // Convert back to base64 in chunks to avoid call stack size exceeded
      let binary = '';
      const chunk_size = 0x8000;
      for (let i = 0; i < combined.length; i += chunk_size) {
        binary += String.fromCharCode.apply(null, Array.from(combined.subarray(i, i + chunk_size)));
      }
      finalAudioData = btoa(binary);
      finalMimeType = 'audio/wav';
    } catch (e) {
      console.error("Error adding WAV header:", e);
      // Fallback to raw base64 if header fails
      let binary = '';
      const chunk_size = 0x8000;
      for (let i = 0; i < combinedPcmBytes.length; i += chunk_size) {
        binary += String.fromCharCode.apply(null, Array.from(combinedPcmBytes.subarray(i, i + chunk_size)));
      }
      finalAudioData = btoa(binary);
    }
  } else {
    // If it's not PCM (e.g., mp3), we can't just concatenate bytes easily without decoding.
    // But Gemini TTS currently returns PCM. If it returns something else, this might produce invalid audio.
    let binary = '';
    const chunk_size = 0x8000;
    for (let i = 0; i < combinedPcmBytes.length; i += chunk_size) {
      binary += String.fromCharCode.apply(null, Array.from(combinedPcmBytes.subarray(i, i + chunk_size)));
    }
    finalAudioData = btoa(binary);
  }

  return {
    data: finalAudioData,
    mimeType: finalMimeType
  };
};

export const transcribeAudio = async (
  base64Audio: string,
  mimeType: string
): Promise<string> => {
  try {
    const response = await fetch('/api/gemini/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        base64Audio,
        mimeType
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || response.statusText);
    }

    const data = await parseJsonResponseSafe<{ text?: string }>(response, 'تحويل الصوت إلى نص');
    return data.text?.trim() || "";
  } catch (error) {
    console.warn('Audio transcription error:', error);
    throw error;
  }
};

export interface OpenCodeServerStatus {
  connected: boolean;
  mode: 'external-opencode-serve' | 'managed-opencode-serve' | 'embedded-runtime';
  apiVersion: 'v2' | 'v1' | 'embedded';
  serverUrl: string;
  externalServerUrl: string | null;
  sessionUrl: string;
  activeSessionId: string;
  activeAgent: string;
  activeModel: string;
  directory: string;
  sessionsCount: number;
  agents: Array<{ name: string; description: string; mode: string; builtIn?: boolean; tools: string[] }>;
  tools: Array<{ name: string; title: string; description: string; enabled?: boolean }>;
  hasCli: boolean;
  cliPath: string | null;
  pid: number | null;
  port: number;
  startedAt: number;
  uptimeSec: number;
  lastServerError: string | null;
  authSource: string;
  hasManualApiKey: boolean;
  oauthConnected: boolean;
  oauthEmail: string | null;
  oauthOrgName: string | null;
  goUsage?: any;
  environment?: {
    isTermux: boolean;
    isUbuntu: boolean;
    isCloudRun: boolean;
    isRoot: boolean;
    username: string;
    platform: string;
    arch: string;
    nodeVersion: string;
    cwd: string;
  };
  installCommands?: {
    ubuntu: string;
    termux: string;
  };
  notice?: string;
}

export interface OpenCodeSessionSummary {
  id: string;
  title: string;
  directory: string;
  agent: string;
  model: string;
  status: 'idle' | 'busy' | 'error';
  createdAt: number;
  updatedAt: number;
  messageCount: number;
  todosCount: number;
  url: string;
}

export const getOpenCodeServerStatus = async (): Promise<OpenCodeServerStatus> => {
  const res = await fetch('/api/opencode/server/status', { credentials: 'include', cache: 'no-store' });
  return parseJsonResponseSafe<OpenCodeServerStatus>(res, 'حالة سرفر OpenCode');
};

export const controlOpenCodeServer = async (
  action: 'start' | 'restart' | 'stop' | 'auto' | 'connect',
  opts?: { serverUrl?: string; password?: string; port?: number }
): Promise<OpenCodeServerStatus> => {
  const res = await fetch('/api/opencode/server/action', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...(opts || {}) }),
  });
  const data = await parseJsonResponseSafe<OpenCodeServerStatus & { error?: string }>(res, 'إدارة سرفر OpenCode');
  if (!res.ok || (data as any).error) {
    throw new Error((data as any).error || 'تعذر تنفيذ إجراء سرفر OpenCode');
  }
  return data;
};

export const listOpenCodeSessions = async (): Promise<{
  activeSessionId: string;
  sessionUrl: string;
  serverUrl: string;
  sessions: OpenCodeSessionSummary[];
}> => {
  const res = await fetch('/api/opencode/sessions', { credentials: 'include', cache: 'no-store' });
  return parseJsonResponseSafe(res, 'جلسات OpenCode');
};

export const createOpenCodeSession = async (opts?: {
  title?: string;
  agent?: string;
  model?: string;
}): Promise<OpenCodeSessionSummary & { serverUrl: string }> => {
  const res = await fetch('/api/opencode/sessions', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts || {}),
  });
  return parseJsonResponseSafe(res, 'إنشاء جلسة OpenCode');
};

export const selectOpenCodeSession = async (sessionId: string, opts?: { agent?: string; model?: string }) => {
  const res = await fetch(`/api/opencode/sessions/${encodeURIComponent(sessionId)}/select`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts || {}),
  });
  return parseJsonResponseSafe<{ activeSessionId: string; sessionUrl: string; agent: string; model: string }>(
    res,
    'تبديل جلسة OpenCode'
  );
};

export const getOpenCodeSessionMessages = async (sessionId: string) => {
  const res = await fetch(`/api/opencode/sessions/${encodeURIComponent(sessionId)}/messages`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonResponseSafe<{
    sessionID: string;
    url: string;
    todos: OpenCodeTodoItem[];
    messages: Array<{
      id: string;
      role: 'user' | 'assistant';
      agent?: string;
      model?: string;
      createdAt: number;
      parts: OpenCodeStreamPart[];
    }>;
    pendingPermissions: any[];
  }>(res, 'سجل رسائل جلسة OpenCode');
};

export const deleteOpenCodeSession = async (sessionId: string) => {
  const res = await fetch(`/api/opencode/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponseSafe<{ ok: boolean; activeSessionId: string }>(res, 'حذف جلسة OpenCode');
};

export const interruptOpenCodeSession = async (sessionId: string) => {
  const res = await fetch(`/api/opencode/sessions/${encodeURIComponent(sessionId)}/interrupt`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseJsonResponseSafe<{ ok: boolean }>(res, 'إيقاف الجلسة');
};

export const replyOpenCodePermission = async (
  requestId: string,
  reply: 'once' | 'always' | 'reject',
  deviceResult?: any
) => {
  const res = await fetch(`/api/opencode/permissions/${encodeURIComponent(requestId)}/reply`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reply, ...(deviceResult !== undefined ? { deviceResult } : {}) }),
  });
  return parseJsonResponseSafe<{ ok: boolean; reply: string }>(res, 'الرد على طلب الإذن');
};

export const verifyOpenCodeFreeModels = async (models?: string[]) => {
  const res = await fetch('/api/opencode/verify-models', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ models }),
  });
  return parseJsonResponseSafe<{
    checkedAt: number;
    serverMode: string;
    environment: any;
    results: Array<{
      model: string;
      ok: boolean;
      status: number;
      latencyMs: number;
      errorType: string | null;
      replyPreview: string | null;
      message: string;
    }>;
  }>(res, 'فحص نماذج OpenCode المجانية');
};

export interface OpenCodePermissionItem {
  id: string;
  sessionID: string;
  permission: string;
  patterns: string[];
  metadata?: Record<string, any>;
  createdAt: number;
  status: 'pending' | 'approved' | 'rejected';
}

export const listOpenCodePermissions = async (): Promise<OpenCodePermissionItem[]> => {
  const res = await fetch('/api/opencode/permissions', { credentials: 'include', cache: 'no-store' });
  const data = await parseJsonResponseSafe<{ permissions: OpenCodePermissionItem[] }>(res, 'أذونات OpenCode المعلقة');
  return Array.isArray(data?.permissions) ? data.permissions : [];
};

export interface OpenCodeBackgroundTaskItem {
  id: string;
  sessionID: string;
  title: string;
  prompt: string;
  agent: string;
  model: string;
  status: 'running' | 'completed' | 'error' | 'cancelled';
  background: boolean;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  content: string;
  thinking: string;
  error?: string;
  sources?: WebSource[];
  searchQueries?: string[];
  parts: OpenCodeStreamPart[];
}

export const listOpenCodeTasks = async (): Promise<OpenCodeBackgroundTaskItem[]> => {
  const res = await fetch('/api/opencode/tasks', { credentials: 'include', cache: 'no-store' });
  const data = await parseJsonResponseSafe<{ tasks: OpenCodeBackgroundTaskItem[] }>(res, 'مهام OpenCode في الخلفية');
  return Array.isArray(data?.tasks) ? data.tasks : [];
};

export const getOpenCodeTask = async (taskId: string): Promise<OpenCodeBackgroundTaskItem> => {
  const res = await fetch(`/api/opencode/tasks/${encodeURIComponent(taskId)}`, { credentials: 'include', cache: 'no-store' });
  const data = await parseJsonResponseSafe<{ task: OpenCodeBackgroundTaskItem }>(res, 'تفاصيل مهمة OpenCode');
  return data.task;
};

export const startOpenCodeBackgroundTask = async (payload: {
  sessionId?: string;
  agent?: string;
  model?: string;
  prompt?: string;
  messages?: AIMessage[];
  temperature?: number;
  max_tokens?: number;
  enableWebSearch?: boolean;
  enableDeepThinking?: boolean;
  enableTools?: boolean;
}): Promise<OpenCodeBackgroundTaskItem> => {
  const res = await fetch('/api/opencode/tasks', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponseSafe<{ ok: boolean; task: OpenCodeBackgroundTaskItem }>(res, 'تشغيل مهمة OpenCode في الخلفية');
  return data.task;
};

export const cancelOpenCodeTask = async (taskId: string): Promise<OpenCodeBackgroundTaskItem> => {
  const res = await fetch(`/api/opencode/tasks/${encodeURIComponent(taskId)}/cancel`, {
    method: 'POST',
    credentials: 'include',
  });
  const data = await parseJsonResponseSafe<{ ok: boolean; task: OpenCodeBackgroundTaskItem }>(res, 'إيقاف مهمة OpenCode');
  return data.task;
};

export type SharedSpaceMarkerKind = 'idea' | 'todo' | 'note' | 'important' | 'bug' | 'question' | 'done' | 'praise' | 'custom';

export interface SharedSpaceMarker {
  id: string;
  label: string;
  kind: SharedSpaceMarkerKind;
  targetRef?: string;
  author: 'user' | 'builder' | 'opencode';
  createdAt: number;
}

export interface SharedSpaceMessage {
  id: string;
  author: 'user' | 'builder' | 'opencode';
  authorName?: string;
  title?: string;
  content: string;
  markers: SharedSpaceMarker[];
  pinned?: boolean;
  resolved?: boolean;
  replyToId?: string;
  createdAt: number;
  updatedAt: number;
}

export const getSharedSpace = async (): Promise<{
  messages: SharedSpaceMessage[];
  files: {
    boardJson: string;
    boardMarkdown: string;
    agentsMd: string;
    workspaceBridge: string | null;
  };
}> => {
  const res = await fetch('/api/opencode/shared-space', { credentials: 'include', cache: 'no-store' });
  return parseJsonResponseSafe(res, 'المساحة المشتركة مع OpenCode');
};

export const postSharedSpaceMessage = async (payload: {
  author?: 'user' | 'builder' | 'opencode';
  authorName?: string;
  title?: string;
  content: string;
  markers?: Array<{ label: string; kind: SharedSpaceMarkerKind; targetRef?: string }>;
  pinned?: boolean;
  replyToId?: string;
  triggerOpenCode?: boolean;
  model?: string;
  agent?: string;
}): Promise<{ ok: boolean; message: SharedSpaceMessage; task?: OpenCodeBackgroundTaskItem | null }> => {
  const res = await fetch('/api/opencode/shared-space/messages', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponseSafe(res, 'إضافة رسالة في المساحة المشتركة');
};

export const updateSharedSpaceMessage = async (
  id: string,
  payload: {
    title?: string;
    content?: string;
    pinned?: boolean;
    resolved?: boolean;
    addMarker?: { label: string; kind: SharedSpaceMarkerKind; targetRef?: string; author?: 'user' | 'builder' | 'opencode' };
    removeMarkerId?: string;
  }
): Promise<{ ok: boolean; message: SharedSpaceMessage }> => {
  const res = await fetch(`/api/opencode/shared-space/messages/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponseSafe(res, 'تحديث رسالة في المساحة المشتركة');
};

export const deleteSharedSpaceMessage = async (id: string): Promise<{ ok: boolean; id: string }> => {
  const res = await fetch(`/api/opencode/shared-space/messages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponseSafe(res, 'حذف رسالة من المساحة المشتركة');
};

