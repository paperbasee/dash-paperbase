/**
 * What's new: merchant-facing release notes shown in the profile menu's side panel.
 *
 * Rules for adding an entry:
 * - Newest first. Put the new entry at the top.
 * - Keep AT MOST 30 entries (WHATS_NEW_MAX_ENTRIES). When adding the 31st, delete the oldest.
 * - `id` is stable and unique forever once SHIPPED: `<date>-<short-slug>`. Never rename or
 *   reuse a shipped one; the unread dot compares the newest id with the one a merchant
 *   last saw. An entry still held has been seen by nobody, so its id moves with its date
 *   when the batch is restamped — the only way the two can go on agreeing.
 * - `date` is the day the change reached merchants (YYYY-MM-DD).
 * - `version` is the dashboard version it shipped in. For a storefront or platform change,
 *   use the dashboard version that was live when it went out.
 * - `href` is an optional internal dashboard path WITHOUT the locale (e.g. "/orders").
 * - Write for merchants: what they can now do or what got better, in plain words. Never
 *   mention code. Title under ~8 words, body 1-3 short sentences, natural Bangla in `bn`.
 *
 * ## The cap, while NOTHING in this list has shipped
 *
 * "Delete the oldest" assumes the oldest has been seen. Every entry here is
 * held behind the theme system, so deleting one deletes an announcement nobody
 * has read — the checkout's entry on 2026-09-24 was the first addition to hit
 * the cap that way. What that one did instead: it MERGED the two cart entries,
 * which were one feature told twice. Do that, or drop a released entry; never
 * drop a held one to make room. (The search page's entry, the same day, merged
 * the checkout's two -- its page and the form that moved onto it -- and the
 * blog's merged the corners and the card style, both the Style panel -- and
 * the footer's merged the home page's two band entries -- and a blog post's
 * was folded into the blog page's, one feature told once -- and the rest of the
 * home page into the home page's rows, and the header into the footer's -- and
 * the order list's "Payment submitted" merged the two review entries -- and
 * the product page's fold-out rows took in the delivery terms' entry, whose
 * strip they replaced -- and the Integrations cards merged the two entries
 * about pictures in Customization, the pictures given back and the ones that
 * had stopped loading -- and the six palettes took in the corners-and-cards
 * entry: the three choices of one Style panel, told once.)
 *
 * ## Entries written before their release — ONE DATE, RESTAMP IT ON THE DAY
 *
 * An entry is usually written with the work, and the work usually ships within days.
 * The theme system did not: it has been held since 2026-09-16, and everything built
 * since has been held behind it.
 *
 * **Every unreleased entry carries the same date**, because they all reach merchants
 * on the same day — the day the held work ships. That date is a placeholder until
 * then, and it is deliberately ONE date so that shipping day is one edit rather than
 * twenty: change every `2026-09-22` above the first released entry to the real day.
 *
 * **SHIPPED 2026-09-26 in dash 4.118.9, without the restamp** -- it was missed on the
 * day, and a shipped id is never renamed, so that batch keeps `2026-09-22`. Every
 * entry after it carries the day it reaches merchants, like any other.
 *
 * How to tell them apart: production has had nothing newer than **4.7.1**, so any
 * entry above that version is held. As of 2026-09-22 that is the WHOLE list —
 * every released entry has now aged off the 30-entry cap, the last of them
 * (`2026-09-15-whats-new-panel`) when customer reviews were added. So on
 * shipping day: restamp every `2026-09-22` in this file.
 *
 * This used to leave the list genuinely out of order, and
 * `tests/whats-new/content.test.ts` "is sorted newest first" FAILED for a real reason:
 * the fraud-check release was cut from an older base, so it shipped on 2026-09-18 at
 * 4.7.1 while entries written the day before carried 4.8.x. No arrangement fixes a
 * list where one entry has a later date AND a lower version — see the release-branch
 * trap in guidelines/releasing-safely.md. Giving the held batch one placeholder date
 * clears it honestly. Do not loosen the test instead; that would hide the next one.
 */

export const WHATS_NEW_TAGS = ["new", "improved", "fixed"] as const;

export type WhatsNewTag = (typeof WHATS_NEW_TAGS)[number];

export interface LocalizedText {
  en: string;
  bn: string;
}

export interface WhatsNewEntry {
  id: string;
  date: string;
  version: string;
  tag: WhatsNewTag;
  title: LocalizedText;
  body: LocalizedText;
  href?: string;
}

export const WHATS_NEW_MAX_ENTRIES = 30;

export const WHATS_NEW_ENTRIES: readonly WhatsNewEntry[] = [
  {
    id: "2026-12-06-invited-people-join-your-shop",
    date: "2026-12-06",
    version: "4.217.4",
    tag: "fixed",
    title: {
      en: "People you invite join your shop right away",
      bn: "আপনি যাঁদের আমন্ত্রণ জানান, তাঁরা সরাসরি আপনার দোকানে যোগ দেন",
    },
    body: {
      en: "Someone you invited to your team could be asked to create a shop of their own after opening the link in the sign-up email. Now they come back to your invite and join your shop, even when they open the link on another phone. Their email is already filled in, the one you invited.",
      bn: "আপনার টিমে আমন্ত্রণ পাওয়া কেউ সাইন আপের ইমেইলের লিংক খুললে তাঁকে নিজের দোকান খুলতে বলা হতে পারত। এখন তিনি আপনার আমন্ত্রণেই ফিরে আসেন আর আপনার দোকানে যোগ দেন, অন্য ফোনে লিংক খুললেও। যে ইমেইলে আমন্ত্রণ পাঠিয়েছেন, সেটি আগে থেকেই বসানো থাকে।",
    },
    href: "/settings?tab=team",
  },
  {
    id: "2026-12-06-returning-shoppers-in-abandoned-checkouts",
    date: "2026-12-06",
    version: "4.217.2",
    tag: "fixed",
    title: {
      en: "Returning shoppers and thana in Abandoned checkouts",
      bn: "অসমাপ্ত চেকআউটে ফিরে আসা ক্রেতা আর থানা",
    },
    body: {
      en: "After you turned an abandoned checkout into an order, that shopper's next unfinished checkout did not show in your list. Now it does, and their cart is emptied when you make the order, so they do not order the same things twice. The thana they typed is now filled in for you too.",
      bn: "অসমাপ্ত চেকআউটকে অর্ডারে রূপান্তর করার পর সেই ক্রেতার পরের অসমাপ্ত চেকআউট তালিকায় আসত না। এখন আসে, আর আপনি অর্ডারটি তৈরি করলে তাঁর কার্ট খালি হয়ে যায়, তাই একই জিনিস দুবার অর্ডার হয় না। তাঁর লেখা থানাও এখন নিজে থেকেই বসে যায়।",
    },
    href: "/orders/abandoned",
  },
  {
    id: "2026-12-06-abandoned-checkout-orders-say-so",
    date: "2026-12-06",
    version: "4.217.0",
    tag: "new",
    title: {
      en: "See which orders came from abandoned checkouts",
      bn: "কোন অর্ডার অসমাপ্ত চেকআউট থেকে এসেছে, দেখুন",
    },
    body: {
      en: "When you turn an abandoned checkout into an order, the order now carries an \"Abandoned checkout\" mark, in your list and when you open it.",
      bn: "অসমাপ্ত চেকআউটকে অর্ডারে রূপান্তর করলে এখন সেই অর্ডারে 'অসমাপ্ত চেকআউট' চিহ্ন থাকে, তালিকায় আর অর্ডারটি খুললেও।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-06-add-order-beside-your-orders",
    date: "2026-12-06",
    version: "4.216.0",
    tag: "improved",
    title: {
      en: "Add an order without leaving your orders",
      bn: "অর্ডারের তালিকা না ছেড়েই অর্ডার যোগ করুন",
    },
    body: {
      en: "Add order now opens the form on the right of the Orders page, where an open order shows, and your list stays beside it. Each product shows its photo and its price, which comes from the product and the size or colour picked. When you save, the new order opens right there.",
      bn: "এখন 'অর্ডার যোগ করুন' চাপলে ফর্মটি খোলে অর্ডার পেজের ডান দিকে, যেখানে খোলা অর্ডার দেখায়, আর আপনার তালিকা পাশেই থাকে। প্রতিটি পণ্যের ছবি আর দাম দেখায়, দাম আসে পণ্য আর বেছে নেওয়া সাইজ বা রং থেকে। সেভ করলে নতুন অর্ডারটি সেখানেই খুলে যায়।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-06-easier-order-editing",
    date: "2026-12-06",
    version: "4.214.0",
    tag: "improved",
    title: {
      en: "Easier delivery and sizes when you edit an order",
      bn: "অর্ডার এডিটে ডেলিভারি আর সাইজ বেছে নেওয়া এখন সহজ",
    },
    body: {
      en: "When you edit or add an order, pick the delivery area with one tap and see each delivery option with its price, as your shoppers do at checkout. Sizes and colours are buttons that show what is sold out and how many are left, and the new total shows next to the old one.",
      bn: "অর্ডার এডিট বা যোগ করার সময় এক চাপে ডেলিভারি এলাকা বেছে নিন, আর প্রতিটি ডেলিভারি অপশনের দাম দেখুন, যেমন ক্রেতারা চেকআউটে দেখেন। সাইজ আর রং এখন বোতাম, তাতে দেখা যায় কোনটা স্টকে নেই আর কয়টা বাকি, আর নতুন মোট দেখায় আগের মোটের পাশে।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-06-simpler-shipping-settings",
    date: "2026-12-06",
    version: "4.214.0",
    tag: "improved",
    title: {
      en: "Shipping settings, one delivery area at a time",
      bn: "শিপিং সেটিংস, এক এক ডেলিভারি এলাকা ধরে",
    },
    body: {
      en: "Settings, Shipping now lists your delivery areas, each with its delivery options and prices right in it. Add an option with a name and a price, make it free above an order total, or switch it off in one area only. You can also set each area's delivery time.",
      bn: "সেটিংসের শিপিং অংশে এখন আপনার ডেলিভারি এলাকাগুলো দেখায়, প্রতিটির ভেতরেই তার ডেলিভারি অপশন আর দাম। নাম আর দাম দিয়ে অপশন যোগ করুন, নির্দিষ্ট মোটের ওপরে ফ্রি করুন, বা শুধু একটি এলাকায় বন্ধ রাখুন। প্রতিটি এলাকার ডেলিভারির সময়ও এখন ঠিক করা যায়।",
    },
    href: "/settings?tab=shipping",
  },
  {
    id: "2026-12-06-order-history",
    date: "2026-12-06",
    version: "4.213.0",
    tag: "new",
    title: {
      en: "See everything that happened to an order",
      bn: "অর্ডারে যা যা হয়েছে, সব এক জায়গায়",
    },
    body: {
      en: "An open order's progress now lists what happened, newest first: confirmed, products or prices changed, payments, notes, the fraud check and the courier's steps, each with the time and who did it. The last 10 show first; Show all opens the rest. Older orders show the steps they already had.",
      bn: "খোলা অর্ডারের অগ্রগতিতে এখন দেখায় কী কী হয়েছে, নতুনটা সবার উপরে: নিশ্চিত করা, পণ্য বা দাম বদল, পেমেন্ট, নোট, ফ্রড চেক আর কুরিয়ারের ধাপ, প্রতিটির সময় আর কে করেছে। প্রথমে শেষ ১০টি দেখায়; বাকিগুলো দেখতে 'সব দেখুন' চাপুন। পুরোনো অর্ডারে আগে থেকে রাখা ধাপগুলো দেখায়।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-04-orders-on-your-phone",
    date: "2026-12-04",
    version: "4.212.2",
    tag: "improved",
    title: {
      en: "Who ordered comes first on an open order",
      bn: "খোলা অর্ডারে এখন আগে দেখায় কে অর্ডার করেছে",
    },
    body: {
      en: "On a wide screen, the customer and the fraud check now head the right side, above the order's progress and the courier. On a phone, an open order shows its products, then the customer and the fraud check, then the bill, your note, its progress and the courier.",
      bn: "বড় পর্দায় ডান দিকের শুরুতে এখন গ্রাহক আর ফ্রড চেক, তার নিচে অর্ডারের অগ্রগতি আর কুরিয়ার। ফোনে খোলা অর্ডারে প্রথমে পণ্য, তারপর গ্রাহক ও ফ্রড চেক, এরপর বিল, আপনার নোট, অগ্রগতি আর কুরিয়ার দেখায়।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-04-new-orders-stand-out",
    date: "2026-12-04",
    version: "4.211.0",
    tag: "improved",
    title: {
      en: "New orders stand out in your list",
      bn: "নতুন অর্ডার এখন তালিকায় আলাদা করে চোখে পড়ে",
    },
    body: {
      en: "On the Orders page, an order nobody has opened yet now shows as a light blue card, so new orders are easy to spot. Opening it turns it back to normal.",
      bn: "অর্ডার পাতায় যে অর্ডার এখনও কেউ খোলেনি, সেটি এখন হালকা নীল কার্ডে দেখায়, তাই নতুন অর্ডার সহজেই চোখে পড়ে। খুললেই সেটি আবার স্বাভাবিক হয়ে যায়।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-04-wallet-colours-on-orders",
    date: "2026-12-04",
    version: "4.210.0",
    tag: "improved",
    title: {
      en: "bKash and Nagad payments stand out",
      bn: "বিকাশ আর নগদ পেমেন্ট এখন সহজেই চোখে পড়ে",
    },
    body: {
      en: "On an open order, a bKash or Nagad payment now shows in the wallet's own colour with its logo, and you can see at a glance whether it is submitted, verified or failed.",
      bn: "খোলা অর্ডারে বিকাশ বা নগদ পেমেন্ট এখন ওয়ালেটের নিজের রঙে, তার লোগোসহ দেখায়, আর এক নজরেই বোঝা যায় পেমেন্টটি জমা দেওয়া হয়েছে, যাচাই হয়েছে নাকি ব্যর্থ হয়েছে।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-04-orders-side-by-side",
    date: "2026-12-04",
    version: "4.209.2",
    tag: "new",
    title: {
      en: "Your orders and the open order, side by side",
      bn: "অর্ডারের তালিকা আর খোলা অর্ডার, পাশাপাশি",
    },
    body: {
      en: "The Orders page is now a list of order cards on the left. Click one to see the whole order on the right: products, bill, progress, customer, fraud check and courier. Confirm it, send it to the courier or verify a payment with one button, edit it right there, and write your team's note in place.",
      bn: "অর্ডার পাতা এখন বাঁ দিকে অর্ডারের কার্ডের তালিকা। একটিতে ক্লিক করলে ডান দিকে পুরো অর্ডার দেখবেন: পণ্য, বিল, অগ্রগতি, গ্রাহক, ফ্রড চেক আর কুরিয়ার। এক বোতামে অর্ডার নিশ্চিত করুন, কুরিয়ারে পাঠান বা পেমেন্ট যাচাই করুন, সেখানেই অর্ডার সম্পাদনা করুন, আর আপনার টিমের নোট সেখানেই লিখুন।",
    },
    href: "/orders",
  },
  {
    id: "2026-12-04-custom-plans-on-billing",
    date: "2026-12-04",
    version: "4.208.0",
    tag: "new",
    title: {
      en: "Custom plans on the Billing page",
      bn: "বিলিং পাতায় কাস্টম প্ল্যান",
    },
    body: {
      en: "A shop on a custom plan agreed with Paperbase now sees it on the Billing page: managed by Paperbase, with no renewal date and nothing to pay there. It runs until either side ends it with notice.",
      bn: "Paperbase-এর সাথে চুক্তি করা কাস্টম প্ল্যানের দোকান এখন বিলিং পাতায় সেটি দেখতে পায়: Paperbase পরিচালিত, নবায়নের কোনো তারিখ নেই, সেখানে কিছু পরিশোধ করারও নেই। যেকোনো পক্ষ নোটিশ দিয়ে শেষ না করা পর্যন্ত এটি চলে।",
    },
    href: "/settings?tab=billing",
  },
  {
    id: "2026-12-04-live-updates-stay-connected",
    date: "2026-12-04",
    version: "4.207.3",
    tag: "fixed",
    title: {
      en: "Live order updates connect every time",
      bn: "লাইভ অর্ডার আপডেট এখন প্রতিবার সংযুক্ত হয়",
    },
    body: {
      en: "New orders and payments reach your open dashboard reliably. Before, after a quiet spell the live connection could fail to start for a while.",
      bn: "নতুন অর্ডার আর পেমেন্ট এখন নির্ভরযোগ্যভাবে আপনার খোলা ড্যাশবোর্ডে পৌঁছায়। আগে কিছুক্ষণ চুপচাপ থাকার পর লাইভ সংযোগ কিছু সময় চালু হতে পারত না।",
    },
    href: "/orders",
  },
  {
    id: "2026-11-26-a-new-home-page",
    date: "2026-11-26",
    version: "4.207.3",
    tag: "new",
    title: {
      en: "A new home page",
      bn: "নতুন হোম পেজ",
    },
    body: {
      en: "Your orders, confirmed, pending and cancelled are now tabs over one chart, each against the days before. Right now shows what waits for you, and a few lines tell you what to look at, like orders waiting over a day.",
      bn: "অর্ডার, নিশ্চিত, মুলতুবি আর বাতিল এখন একটি চার্টের ওপর ট্যাব, প্রতিটি আগের দিনগুলোর তুলনায়। 'এই মুহূর্তে' দেখায় কী আপনার অপেক্ষায়, আর কয়েকটি লাইন বলে দেয় কোথায় নজর দেবেন, যেমন এক দিনের বেশি অপেক্ষায় থাকা অর্ডার।",
    },
  },
  {
    id: "2026-11-26-setup-guide-strip",
    date: "2026-11-26",
    version: "4.206.0",
    tag: "improved",
    title: {
      en: "A slimmer setup guide on your home page",
      bn: "হোম পেজে আরও ছোট সেট-আপ গাইড",
    },
    body: {
      en: "The setup guide is now one row of steps across the top of your home page. The next step stands out, and each one opens where it is done.",
      bn: "সেট-আপ গাইড এখন আপনার হোম পেজের ওপরে এক সারির ধাপ। পরের ধাপটি আলাদা করে চোখে পড়ে, আর প্রতিটি ধাপ খোলে যেখানে সেটি করতে হয় সেখানে।",
    },
  },
  {
    id: "2026-11-26-free-trial-shown-at-setup",
    date: "2026-11-26",
    version: "4.206.0",
    tag: "new",
    title: {
      en: "New shops see their free Premium days",
      bn: "নতুন দোকান দেখে তার ফ্রি প্রিমিয়ামের দিন",
    },
    body: {
      en: "When setup finishes, a new shop now sees the free Premium trial it got: how many days, and when they end.",
      bn: "সেট-আপ শেষ হলে নতুন দোকান এখন দেখতে পায় সে কত দিনের ফ্রি প্রিমিয়াম ট্রায়াল পেয়েছে, আর তা কবে শেষ হবে।",
    },
  },
  {
    id: "2026-11-26-new-accounts-go-to-setup",
    date: "2026-11-26",
    version: "4.205.2",
    tag: "fixed",
    title: {
      en: "A new account goes straight to shop setup",
      bn: "নতুন অ্যাকাউন্ট খুললে সরাসরি দোকান সেটআপে",
    },
    body: {
      en: "Someone who had just signed up could land on an empty dashboard that said they didn't have permission. Now anyone without a shop goes straight to setup, where they make their shop.",
      bn: "নতুন সাইন আপ করার পর কেউ কেউ একটি ফাঁকা ড্যাশবোর্ডে পৌঁছে যেতেন, যেখানে লেখা থাকত তাদের অনুমতি নেই। এখন যার দোকান নেই, তিনি সরাসরি সেটআপে যান এবং সেখানে নিজের দোকান তৈরি করেন।",
    },
  },
  {
    id: "2026-11-26-shop-menu-stands-out",
    date: "2026-11-26",
    version: "4.205.1",
    tag: "improved",
    title: {
      en: "Your shop's menu stands out when it opens",
      bn: "দোকানের মেনু খুললে এখন আলাদা করে চোখে পড়ে",
    },
    body: {
      en: "On a computer, when a shopper opens a menu in your shop's header, the page under it now goes darker, so the links stand out clearly from the page.",
      bn: "কম্পিউটারে ক্রেতা আপনার দোকানের হেডারের কোনো মেনু খুললে নিচের পেজটা এখন একটু গাঢ় হয়ে যায়, তাই লিংকগুলো পেজ থেকে আলাদা করে স্পষ্ট দেখা যায়।",
    },
  },
  {
    id: "2026-11-26-security-updates",
    date: "2026-11-26",
    version: "4.205.1",
    tag: "fixed",
    title: {
      en: "Security updates for the dashboard",
      bn: "ড্যাশবোর্ডে নিরাপত্তা আপডেট",
    },
    body: {
      en: "We updated the parts the dashboard is built on, closing known security issues. Nothing changes in how you use it.",
      bn: "ড্যাশবোর্ড যেসব অংশ দিয়ে তৈরি, সেগুলো আপডেট করে জানা নিরাপত্তা সমস্যাগুলো বন্ধ করা হয়েছে। আপনার ব্যবহারে কিছুই বদলাবে না।",
    },
  },
  {
    id: "2026-11-24-fraud-checks-on-your-own-key",
    date: "2026-11-24",
    version: "4.205.0",
    tag: "new",
    title: {
      en: "Fraud checks on your own BD Courier key",
      bn: "নিজের BD Courier কী দিয়ে ফ্রড চেক",
    },
    body: {
      en: "On Premium, Settings > Fraud check lets you run checks on your own BD Courier account: paste your key and Paperbase sets no daily limit. If your key stops working, we say so on your orders, and you can switch back to Paperbase's check any time.",
      bn: "প্রিমিয়ামে এখন সেটিংস > ফ্রড চেক থেকে নিজের BD Courier অ্যাকাউন্টে যাচাই চালাতে পারবেন: আপনার কী পেস্ট করুন, Paperbase কোনো দৈনিক সীমা রাখবে না। কী কাজ করা বন্ধ করলে আপনার অর্ডারেই তা জানিয়ে দেব, আর যেকোনো সময় Paperbase-এর চেকে ফিরে যেতে পারবেন।",
    },
    href: "/settings?tab=fraud_check",
  },
  {
    id: "2026-11-24-enterprise-for-big-campaigns",
    date: "2026-11-24",
    version: "4.204.0",
    tag: "new",
    title: {
      en: "Enterprise, for shops with big campaigns",
      bn: "বড় ক্যাম্পেইনের দোকানের জন্য এন্টারপ্রাইজ",
    },
    body: {
      en: "On Premium, Billing now shows Enterprise: room on our servers that no other shop can take when they are busy, and checkout never turned away. There is no fixed price: talk to us on WhatsApp and we size it for your shop.",
      bn: "প্রিমিয়ামে এখন বিলিং পেজে এন্টারপ্রাইজ দেখাবে: আমাদের সার্ভারে আপনার নিজের জায়গা, সার্ভার ব্যস্ত থাকলেও যা অন্য কোনো দোকান নিতে পারে না, আর চেকআউট কখনো ফেরানো হয় না। নির্দিষ্ট দাম নেই: WhatsApp-এ কথা বলুন, আমরা আপনার দোকানের মাপে ঠিক করে দেব।",
    },
    href: "/settings?tab=billing",
  },
  {
    id: "2026-11-23-clearer-steps-for-your-own-domain",
    date: "2026-11-23",
    version: "4.203.0",
    tag: "improved",
    title: {
      en: "Clearer steps for connecting your own domain",
      bn: "নিজের ডোমেইন যুক্ত করার আরও পরিষ্কার ধাপ",
    },
    body: {
      en: "Connecting your main domain now names the record your DNS provider may call CNAME flattening, ALIAS or ANAME, and says plainly what happens if you use our address instead. If a domain still points at our old server after we move, its row tells you how to fix it.",
      bn: "মূল ডোমেইন যুক্ত করার সময় এখন দেখাবে আপনার DNS প্রোভাইডার যে রেকর্ডকে CNAME flattening, ALIAS বা ANAME বলতে পারে, আর আমাদের ঠিকানা ব্যবহার করলে কী হয় তা সোজাসুজি বলে। আমরা সার্ভার বদলানোর পর কোনো ডোমেইন পুরোনো সার্ভারের দিকে নির্দেশ করলে, তার সারিতেই ঠিক করার উপায় দেখাবে।",
    },
    href: "/settings?tab=domains",
  },
  {
    id: "2026-11-12-a-new-home-page",
    date: "2026-11-12",
    version: "4.202.0",
    tag: "new",
    title: {
      en: "A new home page: what needs you right now",
      bn: "নতুন হোম পেজ: এই মুহূর্তে কী আপনার অপেক্ষায়",
    },
    body: {
      en: "Home now shows the orders placed in the days you pick, where every order stands right now, your latest orders and what needs attention. Each number opens its own list, and owners and Admins see the money Steadfast is holding for them.",
      bn: "হোম পেজে এখন দেখবেন আপনার বেছে নেওয়া দিনগুলোর অর্ডার, প্রতিটি অর্ডার এই মুহূর্তে কোথায় আছে, সাম্প্রতিক অর্ডার আর কোথায় নজর দিতে হবে। প্রতিটি সংখ্যায় চাপলে তার তালিকা খোলে, আর মালিক ও অ্যাডমিন দেখবেন Steadfast-এর কাছে তাঁদের কত টাকা আছে।",
    },
  },
  {
    id: "2026-11-12-page-numbers-on-every-list",
    date: "2026-11-12",
    version: "4.201.0",
    tag: "improved",
    title: {
      en: "Page numbers on every list, and nothing hidden",
      bn: "প্রতিটি তালিকায় পাতার নম্বর, কিছুই লুকানো নেই",
    },
    body: {
      en: "Every list now has page numbers you can jump to, a choice of 24, 48 or 96 rows a page, and it remembers where you were when you refresh. Reviews, coupons and blog posts used to show only their first 24 — all of them are reachable now.",
      bn: "এখন প্রতিটি তালিকায় পাতার নম্বর আছে, যে পাতায় খুশি যেতে পারেন, এক পাতায় ২৪, ৪৮ বা ৯৬টি সারি বেছে নিতে পারেন, আর রিফ্রেশ করলেও আপনি যেখানে ছিলেন সেখানেই থাকবেন। রিভিউ, কুপন আর ব্লগ পোস্টে আগে কেবল প্রথম ২৪টি দেখা যেত — এখন সবগুলোতেই পৌঁছানো যায়।",
    },
  },
  {
    id: "2026-11-10-unlimited-products-and-fraud-checks-a-day",
    date: "2026-11-10",
    version: "4.198.0",
    tag: "improved",
    title: {
      en: "Unlimited products, and your fraud checks on Billing",
      bn: "যত খুশি পণ্য, আর বিলিং-এ আপনার ফ্রড চেক",
    },
    body: {
      en: "Every plan now has unlimited products. Settings > Billing shows how many fraud checks your shop has used today, out of your plan's daily allowance.",
      bn: "এখন প্রতিটি প্ল্যানে যত খুশি পণ্য রাখা যায়। সেটিংস > বিলিং-এ দেখুন আজ আপনার দোকান কয়টি ফ্রড চেক ব্যবহার করেছে, আপনার প্ল্যানের দৈনিক সীমার মধ্যে।",
    },
    href: "/settings?tab=billing",
  },
  {
    id: "2026-11-10-premium-tools-follow-the-plan",
    date: "2026-11-10",
    version: "4.197.1",
    tag: "fixed",
    title: {
      en: "Premium tools follow your plan to the minute",
      bn: "প্রিমিয়াম টুল এখন প্ল্যানের সাথে মিনিট ধরে চলে",
    },
    body: {
      en: "Fraud check, analytics and order emails now pause the moment a plan ends, and start again as soon as a payment is approved. Your settings stay as they were while they wait.",
      bn: "ফ্রড চেক, অ্যানালিটিক্স আর অর্ডার ইমেইল এখন প্ল্যান শেষ হওয়ার সাথে সাথে বন্ধ হয়, আর পেমেন্ট অনুমোদন হলেই আবার চালু হয়। এর মধ্যে আপনার সেটিংস যেমন ছিল তেমনই থাকে।",
    },
    href: "/settings?tab=billing",
  },
  {
    id: "2026-11-10-fraud-check-page",
    date: "2026-11-10",
    version: "4.197.0",
    tag: "new",
    title: {
      en: "Check any phone number for fraud",
      bn: "যেকোনো ফোন নম্বরে ফ্রড চেক",
    },
    body: {
      en: "Sales has a new Fraud check page. Type any buyer's phone number to see if you can send to them: how many parcels were delivered, each courier's record, other merchants' reports and Paperbase's own history. Part of Premium.",
      bn: "বিক্রয়-এ নতুন ফ্রড চেক পেজ এসেছে। যেকোনো ক্রেতার ফোন নম্বর লিখে দেখুন তাঁকে পাঠানো যাবে কি না: কতগুলো পার্সেল ডেলিভার হয়েছে, প্রতিটি কুরিয়ারের হিসাব, অন্য মার্চেন্টদের রিপোর্ট আর Paperbase-এর নিজের হিসাব। প্রিমিয়ামের অংশ।",
    },
    href: "/orders/fraud-check",
  },
  {
    id: "2026-11-08-security-updates",
    date: "2026-11-08",
    version: "4.196.1",
    tag: "fixed",
    title: {
      en: "Security updates for the dashboard",
      bn: "ড্যাশবোর্ডে নিরাপত্তা আপডেট",
    },
    body: {
      en: "We updated the parts the dashboard is built on, closing known security issues. Nothing changes in how you use it.",
      bn: "ড্যাশবোর্ড যেসব অংশ দিয়ে তৈরি, সেগুলো আপডেট করে জানা নিরাপত্তা সমস্যাগুলো বন্ধ করা হয়েছে। আপনার ব্যবহারে কিছুই বদলাবে না।",
    },
  },
  {
    id: "2026-11-05-plans-run-to-the-minute",
    date: "2026-11-05",
    version: "4.196.0",
    tag: "improved",
    title: {
      en: "Plans now run to the minute",
      bn: "প্ল্যান এখন চলে মিনিট ধরে",
    },
    body: {
      en: "A plan now runs exactly 30 days (a yearly one, 365) and ends at the same minute it started, and your shop closes to shoppers that moment: no extra day, no waiting while a payment is checked. Pay before then: a payment approved before the end starts your next period exactly at it, and we email you 3 days and 1 day before. A plan you already have keeps its last day in full and ends at midnight after it.",
      bn: "প্ল্যান এখন ঠিক ৩০ দিন চলে (বছরের প্ল্যান ৩৬৫ দিন), যে মিনিটে শুরু ঠিক সেই মিনিটে শেষ হয়, আর তখনই আপনার শপ ক্রেতাদের জন্য বন্ধ হয়ে যায়: বাড়তি কোনো দিন নেই, পেমেন্ট যাচাইয়ের অপেক্ষাতেও খোলা থাকে না। তার আগেই পেমেন্ট করুন: শেষ হওয়ার আগে অনুমোদিত পেমেন্টে পরের মেয়াদ ঠিক তখনই শুরু হয়, আর শেষ হওয়ার ৩ দিন ও ১ দিন আগে আমরা ইমেইলে জানাই। আপনার এখনকার প্ল্যান তার শেষ দিনটা পুরো পায়, সেই রাত ১২টায় শেষ হয়।",
    },
    href: "/settings?tab=billing",
  },
  {
    id: "2026-11-05-payments-being-checked",
    date: "2026-11-05",
    version: "4.195.0",
    tag: "improved",
    title: {
      en: "Clearer while we check your payment",
      bn: "পেমেন্ট যাচাইয়ের সময় আরও পরিষ্কার",
    },
    body: {
      en: "While we check a payment you sent, Billing says so instead of offering Pay again, and if a payment can't start it now tells you why. A payment sent before your plan ends keeps your shop open for up to 3 days while we check it.",
      bn: "আপনার পাঠানো পেমেন্ট যাচাই করার সময় বিলিং এখন সেটাই দেখায়, আবার পেমেন্ট করতে বলে না। কোনো পেমেন্ট শুরু না হলে এখন কারণটাও জানায়। প্ল্যান শেষ হওয়ার আগে পাঠানো পেমেন্ট যাচাইয়ের সময় আপনার শপ সর্বোচ্চ ৩ দিন খোলা রাখে।",
    },
    href: "/settings?tab=billing",
  },
];
