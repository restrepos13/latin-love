// Copia deliberada (no importada) de un subconjunto pequeño y estable de
// frontend/src/i18n/locales/<lang>/notifications.json ("types.*.body" y
// afines) — el backend y el frontend son deploys separados (EC2 vs Vercel,
// ver docs de despliegue), así que no pueden compartir un archivo fuente en
// build time. Esto es lo único que el backend necesita traducir de verdad:
// el resto de la UI la traduce el frontend solo.
//
// Por qué existe esto: `Notification.title`/`body` se usan para el push real
// (sendPushNotification) que sale disparado en el momento, sin que el
// frontend tenga oportunidad de re-renderizar nada — así que el idioma tiene
// que decidirse ACÁ, contra Profile.primaryLanguage de quien recibe. El
// frontend, aparte, guarda bodyKey/bodyParams y puede volver a renderizar el
// mismo mensaje en su propio idioma de UI actual (ver NotificationsPage.tsx)
// — por eso esta misma redacción también existe en el JSON del frontend.
//
// Si cambia la redacción de un mensaje, hay que tocar los dos lados. Se
// mantiene deliberadamente pequeño (10 claves, no las 275+ del resto de la
// UI) para que ese mantenimiento manual sea viable.

export type NotificationBodyKey =
  | "like"
  | "match"
  | "pendingMatch"
  | "recommendation"
  | "missedLike";

interface TemplateEntry {
  title: string;
  body: string;
  bodyGeneric?: string;
  npcBody?: string;
  npcBodyGeneric?: string;
  fallbackName?: string;
}

type TemplateTable = Record<string, Record<NotificationBodyKey, TemplateEntry>>;

// title = el mismo texto que el frontend usa como "header" para ese tipo de
// notificación (types.<key>.header en notifications.json) — reusado acá tal
// cual para que el push y la lista in-app digan lo mismo.
export const NOTIFICATION_TEMPLATES: TemplateTable = {
  es: {
    like: { title: "Nuevo Like", body: "{{name}} te dio like.", bodyGeneric: "Alguien te dio like." },
    match: { title: "¡Tienes un Fechazo!", body: "Hiciste match con {{name}}." },
    pendingMatch: {
      title: "Fechazo pendiente",
      body: "{{name}} también quiere conocerte. ¡Da el primer paso!",
      fallbackName: "Tu match",
    },
    recommendation: {
      title: "Nueva recomendación",
      body: "Tú y {{name}} comparten {{count}} intereses. Puede ser una buena conversación para empezar.",
    },
    missedLike: {
      title: "Fechazo perdido",
      body: "{{name}} ya te había dado like antes de que lo rechazaras.",
      bodyGeneric: "Alguien que rechazaste ya te había dado like.",
      npcBody: "Rechazaste a {{name}}, pero ya se había interesado en ti.",
      npcBodyGeneric: "Rechazaste a alguien que ya se había interesado en ti.",
    },
  },
  en: {
    like: { title: "New Like", body: "{{name}} liked you.", bodyGeneric: "Someone liked you." },
    match: { title: "You've Got a Match!", body: "You matched with {{name}}." },
    pendingMatch: {
      title: "Pending Match",
      body: "{{name}} wants to meet you too. Take the first step!",
      fallbackName: "Your match",
    },
    recommendation: {
      title: "New Recommendation",
      body: "You and {{name}} share {{count}} interests. Could be a great conversation starter.",
    },
    missedLike: {
      title: "Missed Match",
      body: "{{name}} had already liked you before you passed on them.",
      bodyGeneric: "Someone you passed on had already liked you.",
      npcBody: "You passed on {{name}}, but they were already interested in you.",
      npcBodyGeneric: "You passed on someone who was already interested in you.",
    },
  },
  fr: {
    like: { title: "Nouveau Like", body: "{{name}} t'a liké.", bodyGeneric: "Quelqu'un t'a liké." },
    match: { title: "T'as un Match !", body: "T'as matché avec {{name}}." },
    pendingMatch: {
      title: "Match en attente",
      body: "{{name}} veut aussi te rencontrer. Fais le premier pas !",
      fallbackName: "Ton match",
    },
    recommendation: {
      title: "Nouvelle recommandation",
      body: "Toi et {{name}} avez {{count}} centres d'intérêt en commun. Un bon sujet pour démarrer la conversation.",
    },
    missedLike: {
      title: "Match manqué",
      body: "{{name}} t'avait déjà liké avant que tu ne le/la rejettes.",
      bodyGeneric: "Quelqu'un que tu as rejeté t'avait déjà liké.",
      npcBody: "T'as rejeté {{name}}, qui s'intéressait déjà à toi.",
      npcBodyGeneric: "T'as rejeté quelqu'un qui s'intéressait déjà à toi.",
    },
  },
  ar: {
    like: { title: "إعجاب جديد", body: "أعجب بك {{name}}.", bodyGeneric: "أعجب بك أحدهم." },
    match: { title: "لديك تطابق!", body: "لقد تطابقت مع {{name}}!" },
    pendingMatch: {
      title: "تطابق قيد الانتظار",
      body: "{{name}} يريد التعرف عليك أيضًا. بادر بالخطوة الأولى!",
      fallbackName: "تطابقك",
    },
    recommendation: {
      title: "توصية جديدة",
      body: "لديك أنت و{{name}} {{count}} قواسم مشتركة. قد تكون بداية رائعة لمحادثة!",
    },
    missedLike: {
      title: "تطابق فائت",
      body: "كان {{name}} قد أعجب بك قبل أن تتجاهله.",
      bodyGeneric: "شخص كنت قد تجاهلته أعجب بك بالفعل.",
      npcBody: "لقد تجاهلت {{name}}، لكنه كان مهتمًا بك بالفعل.",
      npcBodyGeneric: "لقد تجاهلت شخصًا كان مهتمًا بك بالفعل.",
    },
  },
  hi: {
    like: { title: "नया लाइक", body: "{{name}} ने आपको लाइक किया।", bodyGeneric: "किसी ने आपको लाइक किया।" },
    match: { title: "आपका मैच हो गया!", body: "आपका {{name}} के साथ मैच हो गया।" },
    pendingMatch: {
      title: "पेंडिंग मैच",
      body: "{{name}} भी आपसे मिलना चाहते हैं। पहला कदम बढ़ाएं!",
      fallbackName: "आपका मैच",
    },
    recommendation: {
      title: "नई सिफारिश",
      body: "आपकी और {{name}} की {{count}} रुचियां मिलती हैं। यह बातचीत शुरू करने का बढ़िया मौका हो सकता है।",
    },
    missedLike: {
      title: "मिस्ड मैच",
      body: "आपके रिजेक्ट करने से पहले ही {{name}} आपको पसंद करता/करती था/थी।",
      bodyGeneric: "जिसे आपने रिजेक्ट किया था, वो पहले से ही आपको पसंद करता/करती था/थी।",
      npcBody: "आपने {{name}} को रिजेक्ट किया, लेकिन वो पहले से ही आपमें दिलचस्पी रखता/रखती था/थी।",
      npcBodyGeneric: "आपने किसी ऐसे व्यक्ति को रिजेक्ट किया जो पहले से ही आपमें दिलचस्पी रखता/रखती था/थी।",
    },
  },
  fa: {
    like: { title: "لایک تازه", body: "{{name}} تو را لایک کرد.", bodyGeneric: "یک نفر تو را لایک کرد." },
    match: { title: "یک متچ برایت رقم خورد!", body: "با {{name}} متچ شدی!" },
    pendingMatch: {
      title: "متچ در انتظار",
      body: "{{name}} هم می‌خواهد تو را بشناسد. قدم اول را تو بردار!",
      fallbackName: "متچ تو",
    },
    recommendation: {
      title: "پیشنهاد تازه",
      body: "تو و {{name}} {{count}} علاقه مشترک دارید. می‌تواند شروع خوبی برای یک گفتگو باشد.",
    },
    missedLike: {
      title: "متچ ازدست‌رفته",
      body: "{{name}} قبل از اینکه ردش کنی، تو را دوست داشت.",
      bodyGeneric: "کسی که رد کردی، از قبل تو را دوست داشت.",
      npcBody: "تو {{name}} را رد کردی، اما او از قبل به تو علاقه داشت.",
      npcBodyGeneric: "تو کسی را رد کردی که از قبل به تو علاقه داشت.",
    },
  },
  ur: {
    like: { title: "نیا لائیک", body: "{{name}} نے آپ کو لائیک کیا۔", bodyGeneric: "کسی نے آپ کو لائیک کیا۔" },
    match: { title: "آپ کا میچ ہو گیا ہے!", body: "آپ کا {{name}} کے ساتھ میچ ہو گیا۔" },
    pendingMatch: {
      title: "زیرِ التوا میچ",
      body: "{{name}} بھی آپ سے ملنا چاہتا ہے۔ پہلا قدم اٹھائیں!",
      fallbackName: "آپ کا میچ",
    },
    recommendation: {
      title: "نئی سفارش",
      body: "آپ اور {{name}} میں {{count}} دلچسپیاں مشترک ہیں۔ یہ بات چیت شروع کرنے کا بہترین موقع ہو سکتا ہے۔",
    },
    missedLike: {
      title: "ہاتھ سے نکلا میچ",
      body: "{{name}} نے آپ کو مسترد کرنے سے پہلے ہی آپ کو لائیک کر دیا تھا۔",
      bodyGeneric: "جسے آپ نے مسترد کیا تھا، اس نے پہلے ہی آپ کو لائیک کر دیا تھا۔",
      npcBody: "آپ نے {{name}} کو مسترد کیا، لیکن وہ پہلے ہی آپ میں دلچسپی رکھتا تھا۔",
      npcBodyGeneric: "آپ نے ایسے شخص کو مسترد کیا جو پہلے ہی آپ میں دلچسپی رکھتا تھا۔",
    },
  },
  bn: {
    like: { title: "নতুন লাইক", body: "{{name}} তোমাকে লাইক করেছে।", bodyGeneric: "কেউ তোমাকে লাইক করেছে।" },
    match: { title: "তোমার একটা ম্যাচ হয়েছে!", body: "তোমার {{name}}-এর সাথে ম্যাচ হয়েছে।" },
    pendingMatch: {
      title: "ম্যাচ পেন্ডিং",
      body: "{{name}}-ও তোমার সাথে দেখা করতে চায়। প্রথম পদক্ষেপ নাও!",
      fallbackName: "তোমার ম্যাচ",
    },
    recommendation: {
      title: "নতুন সুপারিশ",
      body: "তোমার এবং {{name}}-এর মধ্যে {{count}}টি আগ্রহ মিলে যায়। এটা একটা দারুণ কথোপকথন শুরু করার উপায় হতে পারে।",
    },
    missedLike: {
      title: "মিস হওয়া ম্যাচ",
      body: "তুমি {{name}}-কে ফিরিয়ে দেওয়ার আগেই সে তোমাকে পছন্দ করেছিল।",
      bodyGeneric: "তুমি যাকে ফিরিয়ে দিয়েছিলে, সে আগে থেকেই তোমাকে পছন্দ করেছিল।",
      npcBody: "তুমি {{name}}-কে ফিরিয়ে দিয়েছিলে, কিন্তু সে আগে থেকেই তোমার প্রতি আগ্রহী ছিল।",
      npcBodyGeneric: "তুমি এমন একজনকে ফিরিয়ে দিয়েছিলে যে আগে থেকেই তোমার প্রতি আগ্রহী ছিল।",
    },
  },
  tr: {
    like: { title: "Yeni Beğeni", body: "{{name}} seni beğendi.", bodyGeneric: "Biri seni beğendi." },
    match: { title: "Bir Eşleşmen var!", body: "{{name}} ile eşleştin." },
    pendingMatch: {
      title: "Bekleyen eşleşme",
      body: "{{name}} de seninle tanışmak istiyor. İlk adımı at!",
      fallbackName: "Eşleşmen",
    },
    recommendation: {
      title: "Yeni öneri",
      body: "Sen ve {{name}}, {{count}} ortak ilgi alanını paylaşıyorsunuz. Harika bir sohbet başlangıcı olabilir.",
    },
    missedLike: {
      title: "Kaçırılan eşleşme",
      body: "{{name}}, sen onu reddetmeden önce seni zaten beğenmişti.",
      bodyGeneric: "Reddettiğin biri seni zaten beğenmişti.",
      npcBody: "{{name}}'i reddettin, ama o zaten seninle ilgileniyordu.",
      npcBodyGeneric: "Zaten seninle ilgilenen birini reddettin.",
    },
  },
  id: {
    like: { title: "Like Baru", body: "{{name}} menyukaimu.", bodyGeneric: "Seseorang menyukaimu." },
    match: { title: "Kamu Dapat Match!", body: "Kamu match dengan {{name}}." },
    pendingMatch: {
      title: "Match Tertunda",
      body: "{{name}} juga ingin bertemu denganmu. Ambil langkah pertama!",
      fallbackName: "Match-mu",
    },
    recommendation: {
      title: "Rekomendasi Baru",
      body: "Kamu dan {{name}} memiliki {{count}} kesamaan minat. Bisa jadi pembuka obrolan yang seru.",
    },
    missedLike: {
      title: "Match Terlewat",
      body: "{{name}} sudah menyukaimu sebelum kamu menolaknya.",
      bodyGeneric: "Seseorang yang kamu tolak ternyata sudah menyukaimu.",
      npcBody: "Kamu menolak {{name}}, tapi dia sebenarnya sudah tertarik padamu.",
      npcBodyGeneric: "Kamu menolak seseorang yang sebenarnya sudah tertarik padamu.",
    },
  },
  he: {
    like: { title: "לייק חדש", body: "קיבלת לייק מ-{{name}}.", bodyGeneric: "מישהו עשה לך לייק." },
    match: { title: "יש לכם התאמה!", body: "יש לכם התאמה עם {{name}}." },
    pendingMatch: {
      title: "התאמה בהמתנה",
      body: "{{name}} רוצה להכיר אתכם גם כן. עשו את הצעד הראשון!",
      fallbackName: "ההתאמה שלך",
    },
    recommendation: {
      title: "המלצה חדשה",
      body: "לך ול-{{name}} יש {{count}} תחומי עניין משותפים. יכול להיות פתיח מצוין לשיחה.",
    },
    missedLike: {
      title: "התאמה שהוחמצה",
      body: "{{name}} כבר עשה/תה לך לייק לפני שדחית אותו/ה.",
      bodyGeneric: "מישהו שדחית כבר עשה לך לייק.",
      npcBody: "דחית את {{name}}, אבל הוא/היא כבר התעניין/ה בך.",
      npcBodyGeneric: "דחית מישהו שכבר התעניין בך.",
    },
  },
  ps: {
    like: { title: "نوی لایک", body: "{{name}} پر تاسو علاقه لري.", bodyGeneric: "یو څوک پر تاسو علاقه لري." },
    match: { title: "تاسو یو میچ لرئ!", body: "تاسو له {{name}} سره میچ لرئ." },
    pendingMatch: {
      title: "پاتې میچ",
      body: "{{name}} هم غواړي تاسو سره وپیژني. لومړی ګام پورته کړئ!",
      fallbackName: "ستاسو میچ",
    },
    recommendation: {
      title: "نوی وړاندیز",
      body: "تاسو او {{name}} {{count}} ګډ علایق لرئ. دا کولی شي د خبرو اترو ښه پیل وي.",
    },
    missedLike: {
      title: "له لاسه ورکړل شوی میچ",
      body: "مخکې له دې چې تاسو {{name}} رد کړئ، هغه تاسو خوښ کړي وئ.",
      bodyGeneric: "یو چا چې تاسو رد کړی و تاسو یې خوښ کول.",
      npcBody: "تاسو {{name}} رد کړئ، خو هغه دمخه پر تاسو علاقه درلوده.",
      npcBodyGeneric: "تاسو یو داسې چا رد کړئ چې دمخه یې پر تاسو علاقه درلوده.",
    },
  },
  ta: {
    like: { title: "புது லைக்", body: "{{name}} உங்களை லைக் பண்ணிருக்காங்க.", bodyGeneric: "யாரோ ஒருத்தர் உங்களை லைக் பண்ணிருக்காங்க." },
    match: { title: "உங்களுக்கு ஒரு மேட்ச் இருக்கு!", body: "நீங்க {{name}} கூட மேட்ச் ஆகிட்டீங்க." },
    pendingMatch: {
      title: "மேட்ச் பெண்டிங்கா இருக்கு",
      body: "{{name}} உங்களை சந்திக்க ஆசைப்படுறாங்க. நீங்களே முதல் அடி எடுங்க!",
      fallbackName: "உங்க மேட்ச்",
    },
    recommendation: {
      title: "புது பரிந்துரை",
      body: "நீங்களும் {{name}}வும் {{count}} விஷயங்கள்ல பொது ஆர்வம் வெச்சிருக்கீங்க. இது ஒரு நல்ல கான்வர்சேஷன் ஸ்டார்ட்டர் ஆக இருக்கலாம்.",
    },
    missedLike: {
      title: "மிஸ் ஆன மேட்ச்",
      body: "நீங்க பாஸ் பண்றதுக்கு முன்னாடியே {{name}} உங்களை லைக் பண்ணிருந்தாங்க.",
      bodyGeneric: "நீங்க பாஸ் பண்ண ஒருத்தர் முன்னாடியே உங்களை லைக் பண்ணிருந்தாங்க.",
      npcBody: "{{name}}ஐ நீங்க பாஸ் பண்ணீங்க, ஆனா அவங்களுக்கு ஏற்கனவே உங்க மேல இண்டரெஸ்ட் இருந்துச்சு.",
      npcBodyGeneric: "நீங்க ஒருத்தரை பாஸ் பண்ணீங்க, ஆனா அவங்களுக்கு ஏற்கனவே உங்க மேல இண்டரெஸ்ட் இருந்துச்சு.",
    },
  },
  th: {
    like: { title: "มีคนกดถูกใจคุณ", body: "{{name}} กดถูกใจคุณ", bodyGeneric: "มีคนกดถูกใจคุณ" },
    match: { title: "คุณมีแมตช์แล้ว!", body: "คุณแมตช์กับ {{name}} แล้ว" },
    pendingMatch: {
      title: "แมตช์ที่รอดำเนินการ",
      body: "{{name}} ก็อยากเจอคุณเหมือนกัน ลองก้าวแรกดูสิ!",
      fallbackName: "แมตช์ของคุณ",
    },
    recommendation: {
      title: "คำแนะนำใหม่",
      body: "คุณกับ {{name}} มีความสนใจร่วมกัน {{count}} อย่าง อาจเป็นจุดเริ่มต้นบทสนทนาดีๆ ก็ได้",
    },
    missedLike: {
      title: "แมตช์ที่พลาดไป",
      body: "{{name}} เคยกดถูกใจคุณมาก่อนที่คุณจะปฏิเสธ",
      bodyGeneric: "มีคนที่คุณปฏิเสธเคยกดถูกใจคุณมาก่อน",
      npcBody: "คุณปฏิเสธ {{name}} ไป แต่จริงๆ แล้วเขาสนใจคุณอยู่ก่อนแล้ว",
      npcBodyGeneric: "คุณปฏิเสธใครบางคนไป แต่จริงๆ แล้วเขาสนใจคุณอยู่ก่อนแล้ว",
    },
  },
  vi: {
    like: { title: "Lượt thích mới", body: "{{name}} đã thích bạn.", bodyGeneric: "Có người đã thích bạn." },
    match: { title: "Bạn có một Match!", body: "Bạn đã match với {{name}}." },
    pendingMatch: {
      title: "Match đang chờ",
      body: "{{name}} cũng muốn gặp bạn đấy. Hãy là người chủ động trước nhé!",
      fallbackName: "Match của bạn",
    },
    recommendation: {
      title: "Gợi ý mới",
      body: "Bạn và {{name}} có {{count}} điểm chung. Đây có thể là một chủ đề trò chuyện thú vị đấy.",
    },
    missedLike: {
      title: "Match đã bỏ lỡ",
      body: "{{name}} đã thích bạn trước khi bạn bỏ qua họ.",
      bodyGeneric: "Người mà bạn đã bỏ qua từng thích bạn.",
      npcBody: "Bạn đã bỏ qua {{name}}, nhưng họ đã quan tâm đến bạn từ trước.",
      npcBodyGeneric: "Bạn đã bỏ qua một người từng quan tâm đến bạn.",
    },
  },
  ckb: {
    like: { title: "لایکێکی نوێ", body: "{{name}} حەزی لێت کرد.", bodyGeneric: "کەسێک حەزی لێتە." },
    match: { title: "مچێکت هەیە!", body: "تۆ و {{name}} بوون بە مچ!" },
    pendingMatch: {
      title: "مچی چاوەڕوان",
      body: "{{name}} ئەویش دەیەوێت تۆ بناسێت. یەکەم هەنگاو هەڵبگرە!",
      fallbackName: "مچەکەت",
    },
    recommendation: {
      title: "پێشنیارێکی نوێ",
      body: "تۆ و {{name}} {{count}} شتی هاوبەشتان هەیە. دەتوانێت بابەتێکی باش بێت بۆ دەستپێکردنی گفتوگۆ.",
    },
    missedLike: {
      title: "مچی لەدەستچوو",
      body: "{{name}} پێش ئەوەی تۆ ڕەتت بکاتەوە، حەزی لێت بوو.",
      bodyGeneric: "کەسێک کە تۆ ڕەتت کردەوە پێشتر حەزی لێت بوو.",
      npcBody: "تۆ {{name}}ت ڕەتکردەوە، بەڵام ئەو پێشتر حەزی لێت هەبوو.",
      npcBodyGeneric: "تۆ کەسێکت ڕەتکردەوە کە پێشتر حەزی لێت هەبوو.",
    },
  },
  prs: {
    like: { title: "لایک تازه", body: "{{name}} به تو علاقه‌مند شد.", bodyGeneric: "کسی به تو علاقه‌مند شد." },
    match: { title: "یک متچ داری!", body: "با {{name}} متچ شدی." },
    pendingMatch: {
      title: "متچ معلق",
      body: "{{name}} هم می‌خواهد تو را ببیند. قدم اول را بردار!",
      fallbackName: "متچ تو",
    },
    recommendation: {
      title: "پیشنهاد تازه",
      body: "تو و {{name}} {{count}} چیز مشترک دارید. می‌تواند شروع خوبی برای گفتگو باشد.",
    },
    missedLike: {
      title: "متچ از دست رفته",
      body: "{{name}} قبل از اینکه رد کنی‌اش، تو را دوست داشت.",
      bodyGeneric: "کسی که رد کردی، قبلاً تو را دوست داشت.",
      npcBody: "تو {{name}} را رد کردی، اما او قبلاً به تو علاقه داشت.",
      npcBodyGeneric: "تو کسی را رد کردی که قبلاً به تو علاقه داشت.",
    },
  },
  pa: {
    like: { title: "ਨਵਾਂ ਲਾਈਕ", body: "{{name}} ਨੂੰ ਤੁਹਾਡੇ ਵਿੱਚ ਦਿਲਚਸਪੀ ਹੈ।", bodyGeneric: "ਕਿਸੇ ਨੂੰ ਤੁਹਾਡੇ ਵਿੱਚ ਦਿਲਚਸਪੀ ਹੈ।" },
    match: { title: "ਤੁਹਾਡਾ ਮੈਚ ਬਣ ਗਿਆ!", body: "ਤੁਹਾਡਾ {{name}} ਨਾਲ ਮੈਚ ਬਣ ਗਿਆ!" },
    pendingMatch: {
      title: "ਮੈਚ ਬਾਕੀ ਹੈ",
      body: "{{name}} ਵੀ ਤੁਹਾਨੂੰ ਮਿਲਣਾ ਚਾਹੁੰਦਾ/ਚਾਹੁੰਦੀ ਹੈ। ਪਹਿਲਾ ਕਦਮ ਚੁੱਕੋ!",
      fallbackName: "ਤੁਹਾਡਾ ਮੈਚ",
    },
    recommendation: {
      title: "ਨਵੀਂ ਸਿਫਾਰਸ਼",
      body: "ਤੁਹਾਡੇ ਅਤੇ {{name}} ਵਿੱਚ {{count}} ਦਿਲਚਸਪੀਆਂ ਸਾਂਝੀਆਂ ਹਨ। ਇਹ ਗੱਲਬਾਤ ਸ਼ੁਰੂ ਕਰਨ ਦਾ ਵਧੀਆ ਤਰੀਕਾ ਹੋ ਸਕਦਾ ਹੈ।",
    },
    missedLike: {
      title: "ਖੁੰਝਿਆ ਮੌਕਾ",
      body: "ਜਦੋਂ ਤੁਸੀਂ {{name}} ਨੂੰ ਰੱਦ ਕੀਤਾ, ਉਹ ਪਹਿਲਾਂ ਹੀ ਤੁਹਾਨੂੰ ਪਸੰਦ ਕਰਦਾ/ਕਰਦੀ ਸੀ।",
      bodyGeneric: "ਜਿਸ ਨੂੰ ਤੁਸੀਂ ਰੱਦ ਕੀਤਾ ਸੀ, ਉਹ ਪਹਿਲਾਂ ਹੀ ਤੁਹਾਨੂੰ ਪਸੰਦ ਕਰਦਾ/ਕਰਦੀ ਸੀ।",
      npcBody: "ਤੁਸੀਂ {{name}} ਨੂੰ ਰੱਦ ਕੀਤਾ, ਪਰ ਉਹ ਪਹਿਲਾਂ ਹੀ ਤੁਹਾਡੇ ਵਿੱਚ ਦਿਲਚਸਪੀ ਰੱਖਦਾ/ਰੱਖਦੀ ਸੀ।",
      npcBodyGeneric: "ਤੁਸੀਂ ਕਿਸੇ ਅਜਿਹੇ ਵਿਅਕਤੀ ਨੂੰ ਰੱਦ ਕੀਤਾ ਜੋ ਪਹਿਲਾਂ ਹੀ ਤੁਹਾਡੇ ਵਿੱਚ ਦਿਲਚਸਪੀ ਰੱਖਦਾ/ਰੱਖਦੀ ਸੀ।",
    },
  },
  ru: {
    like: { title: "Новый лайк", body: "{{name}} поставил(а) тебе лайк.", bodyGeneric: "Кто-то поставил тебе лайк." },
    match: { title: "У тебя совпадение!", body: "У вас с {{name}} совпадение." },
    pendingMatch: {
      title: "Совпадение ждёт",
      body: "{{name}} тоже хочет познакомиться с тобой. Сделай первый шаг!",
      fallbackName: "Твоё совпадение",
    },
    recommendation: {
      title: "Новая рекомендация",
      body: "У вас с {{name}} {{count}} общих интересов. Отличный повод начать разговор.",
    },
    missedLike: {
      title: "Упущенное совпадение",
      body: "{{name}} поставил(а) тебе лайк ещё до того, как ты его(её) отклонил(а).",
      bodyGeneric: "Кто-то, кого ты отклонил(а), уже поставил тебе лайк раньше.",
      npcBody: "Ты отклонил(а) {{name}}, но он(она) уже был(а) заинтересован(а) в тебе.",
      npcBodyGeneric: "Ты отклонил(а) того, кто уже был заинтересован в тебе.",
    },
  },
  ja: {
    like: { title: "新しいいいね", body: "{{name}}さんがあなたにいいねしました。", bodyGeneric: "誰かがあなたにいいねしました。" },
    match: { title: "マッチしました!", body: "{{name}}さんとマッチしました。" },
    pendingMatch: {
      title: "保留中のマッチ",
      body: "{{name}}さんもあなたのことが気になっています。最初の一歩を踏み出しましょう!",
      fallbackName: "あなたのマッチ",
    },
    recommendation: {
      title: "新しいおすすめ",
      body: "あなたと{{name}}さんは{{count}}個の興味を共有しています。会話のきっかけになるかもしれません。",
    },
    missedLike: {
      title: "見逃したいいね",
      body: "{{name}}さんは、あなたがパスする前にいいねを送っていました。",
      bodyGeneric: "パスした相手が、以前あなたにいいねしていました。",
      npcBody: "{{name}}さんをパスしましたが、すでにあなたに興味を持っていました。",
      npcBodyGeneric: "パスした相手は、すでにあなたに興味を持っていました。",
    },
  },
  ko: {
    like: { title: "새로운 좋아요", body: "{{name}}님이 좋아요를 눌렀어요.", bodyGeneric: "누군가 좋아요를 눌렀어요." },
    match: { title: "매치됐어요!", body: "{{name}}님과 매치됐어요." },
    pendingMatch: {
      title: "대기 중인 매치",
      body: "{{name}}님도 당신을 알고 싶어해요. 먼저 다가가 보세요!",
      fallbackName: "매치 상대",
    },
    recommendation: {
      title: "새로운 추천",
      body: "당신과 {{name}}님은 관심사 {{count}}개를 공유하고 있어요. 대화를 시작하기 좋은 상대예요.",
    },
    missedLike: {
      title: "놓친 매치",
      body: "{{name}}님은 당신이 거절하기 전에 이미 좋아요를 눌렀었어요.",
      bodyGeneric: "거절했던 누군가가 이미 당신에게 좋아요를 눌렀었어요.",
      npcBody: "{{name}}님을 거절했지만, 이미 당신에게 관심이 있었어요.",
      npcBodyGeneric: "이미 당신에게 관심이 있던 사람을 거절했어요.",
    },
  },
  te: {
    like: { title: "కొత్త లైక్", body: "{{name}} నీకు లైక్ ఇచ్చారు.", bodyGeneric: "ఎవరో నీకు లైక్ ఇచ్చారు." },
    match: { title: "నీకు ఒక మ్యాచ్ వచ్చింది!", body: "నువ్వు {{name}}తో మ్యాచ్ అయ్యావు." },
    pendingMatch: {
      title: "పెండింగ్‌లో ఉన్న మ్యాచ్",
      body: "{{name}} కూడా నిన్ను తెలుసుకోవాలని అనుకుంటున్నారు. మొదటి అడుగు వెయ్యి!",
      fallbackName: "నీ మ్యాచ్",
    },
    recommendation: {
      title: "కొత్త రికమెండేషన్",
      body: "నీకు, {{name}}కి {{count}} ఇష్టాలు కామన్‌గా ఉన్నాయి. కబుర్లు మొదలుపెట్టడానికి ఇది మంచి పాయింట్ కావొచ్చు.",
    },
    missedLike: {
      title: "మిస్ అయిన మ్యాచ్",
      body: "నువ్వు రిజెక్ట్ చేయడానికి ముందే {{name}} నీకు లైక్ ఇచ్చారు.",
      bodyGeneric: "నువ్వు రిజెక్ట్ చేసిన ఎవరో నీకు ముందే లైక్ ఇచ్చారు.",
      npcBody: "నువ్వు {{name}}ను రిజెక్ట్ చేశావు, కానీ వాళ్లకు నువ్వంటే ఇప్పటికే ఇంట్రెస్ట్ ఉంది.",
      npcBodyGeneric: "నీ మీద ఇప్పటికే ఇంట్రెస్ట్ ఉన్న ఒకరిని నువ్వు రిజెక్ట్ చేశావు.",
    },
  },
  arz: {
    like: { title: "لايك جديد", body: "{{name}} عملك لايك.", bodyGeneric: "حد عملك لايك." },
    match: { title: "عندك ماتش!", body: "عملت ماتش مع {{name}}." },
    pendingMatch: {
      title: "ماتش معلق",
      body: "{{name}} كمان عايز يتعرف عليك. اخطي الخطوة الأولى!",
      fallbackName: "الماتش بتاعك",
    },
    recommendation: {
      title: "توصية جديدة",
      body: "انت و {{name}} عندكوا {{count}} اهتمامات مشتركة. ممكن تبقى بداية كلام حلوة.",
    },
    missedLike: {
      title: "ماتش فايتك",
      body: "{{name}} كان عملك لايك قبل ما ترفضه.",
      bodyGeneric: "حد رفضته كان عملك لايك.",
      npcBody: "رفضت {{name}}، بس هو كان مهتم بيك خلاص.",
      npcBodyGeneric: "رفضت حد كان مهتم بيك خلاص.",
    },
  },
};

function interpolate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match
  );
}

// variant selecciona entre las hasta 4 formas de "body" que puede tener una
// misma clave (con/sin nombre real, y — solo missedLike — la variante NPC
// con redacción distinta a la de rechazar a una persona real). "generic" y
// "npc"/"npcGeneric" no aplican a like/match/pendingMatch/recommendation —
// resolveBodyTemplate cae de vuelta a "default" si la variante pedida no
// existe para esa clave, así los call sites no necesitan saber cuáles
// combinaciones son válidas.
export type NotificationBodyVariant = "default" | "generic" | "npc" | "npcGeneric";

function resolveBodyTemplate(entry: TemplateEntry, variant: NotificationBodyVariant): string {
  if (variant === "generic" && entry.bodyGeneric) return entry.bodyGeneric;
  if (variant === "npc" && entry.npcBody) return entry.npcBody;
  if (variant === "npcGeneric" && entry.npcBodyGeneric) return entry.npcBodyGeneric;
  return entry.body;
}

export interface RenderedNotification {
  title: string;
  body: string;
}

// El path exacto de la clave "body" dentro de types.<key> en
// notifications.json (frontend, los 18 idiomas) — mismo nombre de campo que
// el TemplateEntry de acá arriba, así los dos lados nunca pueden
// desincronizarse en cuál variante corresponde a cuál sufijo. Se guarda tal
// cual en Notification.bodyKey para que el frontend pueda hacer
// t(`types.${bodyKey}`, bodyParams) sin tener que reimplementar esta misma
// selección de variante en TypeScript del lado del cliente.
export function notificationBodyStorageKey(key: NotificationBodyKey, variant: NotificationBodyVariant): string {
  const suffix: Record<NotificationBodyVariant, keyof TemplateEntry> = {
    default: "body",
    generic: "bodyGeneric",
    npc: "npcBody",
    npcGeneric: "npcBodyGeneric",
  };
  return `${key}.${suffix[variant]}`;
}

// lang: el primaryLanguage de quien RECIBE la notificación (no de quien la
// dispara) — null/no soportado cae a español, igual que el resto de la app
// (ver shouldTranslate en translation.ts, mismo criterio).
export function renderNotificationTemplate(
  key: NotificationBodyKey,
  lang: string | null,
  variant: NotificationBodyVariant,
  params: Record<string, string | number> = {}
): RenderedNotification {
  const table = NOTIFICATION_TEMPLATES[lang ?? "es"] ?? NOTIFICATION_TEMPLATES.es;
  const entry = table[key] ?? NOTIFICATION_TEMPLATES.es[key];

  // {{name}} ausente (no vino en params) y esta clave tiene un nombre
  // genérico propio (pendingMatch) — se usa ese en vez de dejar "{{name}}"
  // literal en el texto final.
  const resolvedParams =
    !("name" in params) && entry.fallbackName ? { ...params, name: entry.fallbackName } : params;

  return {
    title: entry.title,
    body: interpolate(resolveBodyTemplate(entry, variant), resolvedParams),
  };
}
