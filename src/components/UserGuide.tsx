import { motion, AnimatePresence } from 'motion/react';
import { X, BookOpen, Book, Mic, Settings2, Compass, Heart, Sparkles, Navigation, Monitor } from 'lucide-react';

interface UserGuideProps {
  show: boolean;
  onClose: () => void;
}

export const UserGuide = ({ show, onClose }: UserGuideProps) => {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, y: 20, opacity: 0 }}
            className="bg-white dark:bg-[#1c1917] rounded-[2.5rem] w-full max-w-2xl max-h-[85vh] overflow-hidden shadow-2xl border border-amber-100/20"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-6 border-b border-amber-100 dark:border-amber-900/30 flex justify-between items-center bg-amber-50/50 dark:bg-amber-900/10">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 rounded-xl shadow-inner">
                  <BookOpen size={20} />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-amber-900 dark:text-amber-100">دليل المستخدم الشامل</h2>
                  <p className="text-xs text-amber-800/75 dark:text-amber-200/75">كيفية الاستخدام والتحكم في تطبيق القرآن الكريم</p>
                </div>
              </div>
              <button 
                onClick={onClose}
                className="p-2 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded-xl transition-all text-amber-800 dark:text-amber-200 active:scale-90"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 sm:p-6 overflow-y-auto max-h-[calc(85vh-84px)] custom-scrollbar text-right space-y-8" dir="rtl">
              
              {/* Introduction */}
              <section className="mb-12">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-1.5 h-8 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.5)]"></div>
                  <h3 className="text-2xl font-bold text-amber-900 dark:text-amber-100">مرحباً بك في "مداد الرحمن"</h3>
                </div>
                <p className="text-lg leading-relaxed text-amber-950/80 dark:text-amber-100/80 font-vazir">
                  هذا التطبيق ليس مجرد مصحف رقمي، بل هو رفيق ذكي لرحلتك مع كتاب الله. تم تصميمه ليكون "محراباً" إلكترونياً يجمع بين قدسية النص وذكاء التقنية، ليوفر لك تجربة تدبر فريدة وعميقة.
                </p>
                <div className="mt-4 p-4 bg-emerald-500/10 dark:bg-emerald-500/5 rounded-2xl border border-emerald-500/20">
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                    <Sparkles size={16} /> تحديث احترافي:
                  </p>
                  <p className="text-sm text-emerald-900/60 dark:text-emerald-200/60 mt-1">
                    تم تحديث الواجهة لتكون أكثر ديناميكية وانسيابية، مع إضافة سكرولات احترافية وتحسينات بصرية دقيقة تضمن راحة العين وسهولة التنقل.
                  </p>
                </div>
              </section>

              {/* Core Features Grid */}
              <section className="mb-12">
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-1.5 h-8 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.5)]"></div>
                  <h3 className="text-2xl font-bold text-amber-900 dark:text-amber-100">الميزات الذكية وكيفية استخدامها</h3>
                </div>
                
                <div className="grid gap-4 sm:gap-5">
                  {/* AI Assistant - Draggable */}
                  <div className="group bg-gradient-to-br from-amber-500/10 to-orange-600/10 dark:from-amber-500/5 dark:to-orange-600/5 p-5 sm:p-6 rounded-2xl border border-amber-200/50 dark:border-amber-900/30 transition-all relative overflow-hidden">
                    <div className="flex items-start gap-4 relative z-10">
                      <div className="p-3 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl shadow-md text-white shrink-0">
                        <Sparkles size={22} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-lg sm:text-xl text-amber-900 dark:text-amber-100 mb-2">المساعد الذكي (AI Hub)</h4>
                        <p className="text-amber-950/80 dark:text-amber-100/80 leading-relaxed text-sm sm:text-base mb-3">
                          بوابتك للتدبر العميق. اسأل عن معاني الآيات، أسباب النزول، أو اطلب تلخيصاً لموضوعات السورة.
                        </p>
                        <div className="bg-white/70 dark:bg-black/25 p-3 rounded-xl border border-amber-200/40 dark:border-amber-900/30">
                          <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                            <Compass size={14} /> تلميح ذكي:
                          </p>
                          <p className="text-xs sm:text-sm text-amber-900/80 dark:text-amber-200/80 mt-1">
                            يمكنك تحريك زر المساعد في أي مكان على الشاشة! <strong>اضغط عليه مطولاً</strong> ثم اسحبه للموضع الذي يريحك أثناء القراءة.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Ayah Context Menu */}
                  <div className="group bg-amber-50/60 dark:bg-amber-900/10 p-5 sm:p-6 rounded-2xl border border-amber-200/50 dark:border-amber-900/30">
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-white dark:bg-amber-900/30 rounded-xl shadow-sm text-amber-600 dark:text-amber-400 shrink-0">
                        <Navigation size={22} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-lg sm:text-xl text-amber-900 dark:text-amber-100 mb-2">قائمة الخيارات السريعة للآية</h4>
                        <p className="text-amber-950/80 dark:text-amber-100/80 leading-relaxed text-sm sm:text-base">
                          <strong>اضغط مطولاً</strong> على أي آية (أو انقر بزر الفأرة الأيمن) لتظهر لك قائمة الخيارات:
                        </p>
                        <ul className="mt-2.5 space-y-1.5 text-sm text-amber-900/80 dark:text-amber-200/80 list-disc list-inside pr-2">
                          <li>تحليل القراءات العشر المتواترة للآية.</li>
                          <li>الوصول الفوري لتفاسير كبار العلماء (ابن كثير، الطبري، الميسر).</li>
                          <li>طلب تفسير فوري مدعوم بالذكاء الاصطناعي.</li>
                        </ul>
                        <div className="mt-3 bg-emerald-500/10 dark:bg-emerald-500/10 p-3 rounded-xl border border-emerald-500/20">
                          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                            <Book size={14} /> ميزة عملية:
                          </p>
                          <p className="text-xs sm:text-sm text-emerald-900/80 dark:text-emerald-200/80 mt-1">
                            التفاسير تفتح مباشرة في <strong>نافذة المساعد الذكي</strong> لمتابعة القراءة والرجوع للتفسير دون مغادرة موضعك في السورة.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Noor UI */}
                  <div className="group bg-amber-50/60 dark:bg-amber-900/10 p-5 sm:p-6 rounded-2xl border border-amber-200/50 dark:border-amber-900/30">
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-white dark:bg-amber-900/30 rounded-xl shadow-sm text-amber-600 dark:text-amber-400 shrink-0">
                        <Monitor size={22} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-lg sm:text-xl text-amber-900 dark:text-amber-100 mb-2">تجربة النور (Noor UI)</h4>
                        <p className="text-amber-950/80 dark:text-amber-100/80 leading-relaxed text-sm sm:text-base">
                          تم تصميم واجهة القراءة "النور" لتكون بؤرة للتركيز والصفاء الذهني، بإضاءة هادئة وتصميم يقلل المشتتات للتدبر في آيات الله بوضوح.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Octagram */}
                  <div className="group bg-amber-50/60 dark:bg-amber-900/10 p-5 sm:p-6 rounded-2xl border border-amber-200/50 dark:border-amber-900/30">
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-white dark:bg-amber-900/30 rounded-xl shadow-sm text-amber-600 dark:text-amber-400 shrink-0">
                        <Settings2 size={22} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-lg sm:text-xl text-amber-900 dark:text-amber-100 mb-2">النجمة الثمانية التفاعلية</h4>
                        <p className="text-amber-950/80 dark:text-amber-100/80 leading-relaxed text-sm sm:text-base">
                          في أعلى الصفحة، ستجد نجمة ثمانية مزخرفة. انقر عليها لتفعيل الإضاءة والتأثيرات التفاعلية الهادئة.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Search & Voice */}
                  <div className="group bg-amber-50/60 dark:bg-amber-900/10 p-5 sm:p-6 rounded-2xl border border-amber-200/50 dark:border-amber-900/30">
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-white dark:bg-amber-900/30 rounded-xl shadow-sm text-amber-600 dark:text-amber-400 shrink-0">
                        <Mic size={22} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-lg sm:text-xl text-amber-900 dark:text-amber-100 mb-2">البحث الصوتي والنصي</h4>
                        <p className="text-amber-950/80 dark:text-amber-100/80 leading-relaxed text-sm sm:text-base">
                          ابحث عن السور أو الآيات بكتابة أسمائها أو أرقامها، أو استخدم <strong>البحث الصوتي</strong> عبر أيقونة الميكروفون للتحدث مباشرة.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Quick Tips */}
              <section className="mb-12">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-1.5 h-8 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.5)]"></div>
                  <h3 className="text-2xl font-bold text-amber-900 dark:text-amber-100">نصائح سريعة</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 bg-amber-100/30 dark:bg-amber-900/20 rounded-2xl border border-amber-200/20">
                    <p className="text-amber-900 dark:text-amber-100 font-bold mb-1">تغيير الخط والحجم</p>
                    <p className="text-sm text-amber-900/60 dark:text-amber-200/60">من قائمة الإعدادات، يمكنك اختيار نوع الخط العربي الذي يريح عينك وتعديل حجمه.</p>
                  </div>
                  <div className="p-5 bg-amber-100/30 dark:bg-amber-900/20 rounded-2xl border border-amber-200/20">
                    <p className="text-amber-900 dark:text-amber-100 font-bold mb-1">الوضع الليلي</p>
                    <p className="text-sm text-amber-900/60 dark:text-amber-200/60">استخدم أيقونة الشمس/القمر للتبديل بين الأوضاع البصرية لراحة أكبر أثناء القراءة الليلية.</p>
                  </div>
                  <div className="p-5 bg-amber-100/30 dark:bg-amber-900/20 rounded-2xl border border-amber-200/20">
                    <p className="text-amber-900 dark:text-amber-100 font-bold mb-1">المحفوظات (Bookmarks)</p>
                    <p className="text-sm text-amber-900/60 dark:text-amber-200/60">اضغط على أيقونة النجمة بجانب أي آية لحفظها والرجوع إليها لاحقاً من قسم المحفوظات.</p>
                  </div>
                  <div className="p-5 bg-amber-100/30 dark:bg-amber-900/20 rounded-2xl border border-amber-200/20">
                    <p className="text-amber-900 dark:text-amber-100 font-bold mb-1">مشاركة الآيات</p>
                    <p className="text-sm text-amber-900/60 dark:text-amber-200/60">يمكنك نسخ نص الآية أو مشاركتها مباشرة مع أصدقائك عبر وسائل التواصل الاجتماعي.</p>
                  </div>
                </div>
              </section>

              {/* Footer Quote */}
              <div className="mt-12 bg-gradient-to-br from-amber-100 to-amber-50 dark:from-amber-900/40 dark:to-amber-900/10 p-10 rounded-[3rem] text-center border-2 border-dashed border-amber-300/50 dark:border-amber-700/50 relative overflow-hidden">
                <div className="absolute -top-10 -left-10 text-amber-200 dark:text-amber-800/20 opacity-30 rotate-12">
                  <Heart size={150} fill="currentColor" />
                </div>
                <p className="text-3xl font-bold text-amber-900 dark:text-amber-100 mb-4 relative z-10 font-quran">
                  "خيركم من تعلم القرآن وعلمه"
                </p>
                <p className="text-amber-800/70 dark:text-amber-200/70 text-lg relative z-10">
                  نسأل الله أن يجعل هذا العمل خالصاً لوجهه الكريم، وأن يكون حجة لنا لا علينا.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
