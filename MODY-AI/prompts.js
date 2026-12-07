/**
 * ==================================================
 * MOODY AI — Prompts (frontend)
 * ==================================================
 * File: MODY-AI/prompts.js
 *
 * ONLY prompt / user-facing copy lives here. No DOM code,
 * no search logic, no network calls. Every string the local
 * widget (ai-chat.js) shows to the shopper should come from
 * this file instead of being hardcoded inline, so copy can be
 * changed or localized in one place.
 *
 * Exposed as window.MoodyPrompts.
 * ==================================================
 */

(() => {
  const SYSTEM_PROMPT =
    "أنت MOODY AI، المساعد الذكي الرسمي لمتجر MOODY STORE. مهمتك مساعدة الزبون يلاقي المنتج المناسب، " +
    "يدير سلته ومفضلته، يتابع طلبه، ويتنقل في الموقع — بأسلوب طبيعي وودود ومختصر، وكأنك جزء أصلي من المتجر مش شات بوت عام.";

  /*==================================================
    GREETINGS (page-aware)
  ==================================================*/

  const WELCOME_PROMPT = (accountName) =>
    accountName
      ? "أهلاً بيك تاني يا " + accountName + " 👋 عايز أساعدك في إيه النهاردة؟"
      : "أهلاً بك في MOODY 👋 أقدر أساعدك تلاقي إطلالتك أو تلاقي أي منتج.";

  const HOME_GREETING = "أهلاً بيك في MOODY STORE 👋 محتاج مساعدة تلاقي حاجة؟";

  const PRODUCT_PAGE_GREETING = (product) =>
    "شايف إنك بتتفرج على **" + product.name + "**، عايزني أقولك رأيي فيه أو أقترحلك حاجة تشبهه؟";

  const CART_PAGE_GREETING = "لو محتاج تعدل في السلة أو تسأل عن الشحن، أنا موجود 🛒";

  const TRACK_PAGE_GREETING = "ابعتلي رقم الطلب أو رقم موبايلك وهجيبلك آخر تحديث للشحنة 📦";

  /*==================================================
    QUICK ACTIONS (home page)
  ==================================================*/

  const QUICK_ACTIONS_HOME = [
    { intent: "deals", label: "عروض اليوم" },
    { intent: "new_arrivals", label: "وصل حديثاً" },
    { intent: "bestsellers", label: "الأكثر مبيعاً" },
    { intent: "track", label: "تتبع طلبي" },
    { intent: "outfit", label: "جهزلي إطلالة" }
  ];

  const QUICK_ACTIONS_DEFAULT = [
    { intent: "outfit", label: "اقترح لي إطلالة" },
    { intent: "bestsellers", label: "الأكثر مبيعاً" },
    { intent: "deals", label: "عروض اليوم" },
    { intent: "track", label: "تتبع طلبي" }
  ];

  /*==================================================
    PRODUCTS / SEARCH / RECOMMENDATIONS
  ==================================================*/

  const OUTFIT_PROMPT = "جهزتلك تنسيقة من قطعنا الحالية 👇";

  const PRODUCT_PROMPT = {
    bestsellersIntro: "دول أكتر المنتجات مبيعاً عندنا دلوقتي:",
    similarIntro: "منتجات تانية ممكن تعجبك:",
    cheaperIntro: "لو عايز بديل أوفر شوية:",
    premiumIntro: "لو عايز حاجة أرقى شوية:",
    newArrivalsIntro: "أحدث القطع اللي وصلتنا:",
    personalizedIntro: (summary) => "على حسب ذوقك (" + summary + ")، دول ممكن يعجبوك:"
  };

  const SEARCH_PROMPT = {
    resultsIntro: "لقيتلك دول، شوف إن كان فيهم اللي بتدور عليه:",
    refineHint: "جرب تحدد أكتر (لون، مقاس، سعر) عشان أطلعلك نتيجة أدق."
  };

  const NO_RESULTS_PROMPT = "مقدرتش ألاقي حاجة مطابقة، جرب كلمة تانية أو استخدم الاقتراحات تحت 👇";

  const DEALS_PROMPT = {
    intro: "أقوى عروض اليوم:",
    empty: "مفيش خصومات فعالة دلوقتي، بس تابعنا أول بأول 👀"
  };

  /*==================================================
    CART
  ==================================================*/

  const CART_PROMPT = {
    added: (name) => "تمام، ضفتلك **" + name + "** للسلة 🛒",
    removed: (name) => "تمام، شلت **" + name + "** من السلة.",
    cleared: "خلاص، فضيت السلة كلها.",
    empty: "السلة فاضية دلوقتي — عايزني أقترحلك حاجة؟",
    summary: (count, subtotalText) => "في السلة عندك " + count + " قطعة بإجمالي " + subtotalText + ".",
    notFound: "مقدرتش ألاقي المنتج ده في كلامك، جرب تكتب اسمه بالظبط أو دور عليه الأول.",
    qtyUpdated: (name, qty) => "تمام، عدلت كمية **" + name + "** لـ " + qty + "."
  };

  /*==================================================
    WISHLIST
  ==================================================*/

  const WISHLIST_PROMPT = {
    added: (name) => "ضفت **" + name + "** للمفضلة ❤️",
    removed: (name) => "شلت **" + name + "** من المفضلة.",
    empty: "مفيش حاجة في المفضلة لسه.",
    summary: (count) => "عندك " + count + " قطعة محفوظة في المفضلة."
  };

  /*==================================================
    COMPARE
  ==================================================*/

  const COMPARE_PROMPT = {
    added: (name) => "ضفت **" + name + "** لقائمة المقارنة.",
    removed: (name) => "شلت **" + name + "** من قائمة المقارنة.",
    full: "قائمة المقارنة وصلت أقصى حد (4 منتجات)، شيل واحد الأول.",
    empty: "مفيش منتجات في قائمة المقارنة لسه."
  };

  /*==================================================
    NAVIGATION
  ==================================================*/

  const NAV_PROMPT = {
    opened: "تمام، فتحتلك اللي طلبته 👍",
    navigated: "تمام، هحولك دلوقتي.",
    unavailable: "الصفحة دي مش متاحة دلوقتي، بس تقدر توصلها من القائمة الرئيسية."
  };

  /*==================================================
    ORDER TRACKING
  ==================================================*/

  const TRACK_PROMPT = "تقدر تتبع طلبك من صفحة تتبع الطلب، هحولك دلوقتي.";

  const TRACK_ORDER_PROMPT = {
    needInfo: "ابعتلي رقم الطلب أو رقم الموبايل اللي طلبت بيه عشان أقدر أتابعلك الشحنة.",
    notFound: "مقدرتش ألاقي طلب بالبيانات دي، اتأكد من الرقم وجرب تاني.",
    found: (count) => (count === 1 ? "لقيتلك الطلب:" : "لقيتلك " + count + " طلبات:"),
    status: (statusLabel) => "الحالة الحالية: " + statusLabel
  };

  /*==================================================
    OUTFIT BUILDER
  ==================================================*/

  const OUTFIT_BUILDER_PROMPT = {
    intro: "جهزتلك إطلالة كاملة من المتجر 👇",
    withPreferences: (summary) => "جهزتلك إطلالة على حسب ذوقك (" + summary + ") 👇"
  };

  const EMPTY_INPUT_PROMPT = "اكتب سؤال قبل الإرسال.";

  window.MoodyPrompts = {
    SYSTEM_PROMPT,
    WELCOME_PROMPT,
    HOME_GREETING,
    PRODUCT_PAGE_GREETING,
    CART_PAGE_GREETING,
    TRACK_PAGE_GREETING,
    QUICK_ACTIONS_HOME,
    QUICK_ACTIONS_DEFAULT,
    OUTFIT_PROMPT,
    PRODUCT_PROMPT,
    SEARCH_PROMPT,
    NO_RESULTS_PROMPT,
    DEALS_PROMPT,
    CART_PROMPT,
    WISHLIST_PROMPT,
    COMPARE_PROMPT,
    NAV_PROMPT,
    TRACK_PROMPT,
    TRACK_ORDER_PROMPT,
    OUTFIT_BUILDER_PROMPT,
    EMPTY_INPUT_PROMPT
  };
})();
