import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "יהי רצון · תפילה לפתיחת החנות",
  description: `תפילה אישית של קרן לפתיחת ${brand.nameAscii}, חנות להשכרת בגדי יוקרה צנועים לנשים.`,
  alternates: { canonical: "/blessing" },
};

/** Keren's own prayer for the opening of the shop — her words, unchanged. */
const PARAGRAPHS = [
  "יְהִי רָצוֹן מִלְּפָנֶיךָ, ה׳ אֱלֹקַי, שֶׁתִּשְׁרֶה בְּרָכָה בַּחֲנוּת הַחֲדָשָׁה שֶׁאֲנִי פּוֹתַחַת. אַתָּה יוֹדֵעַ כַּמָּה מַחֲשָׁבָה, הִשְׁתַּדְּלוּת וְתִקְוָה אֲנִי מְבִיאָה אִתִּי לַהַתְחָלָה הַזֹּאת. תֵּן לִי אֱמוּנָה בַּדֶּרֶךְ, שִׂמְחָה בַּעֲשִׂיָּה וְאֹמֶץ לְהִתְקַדֵּם גַּם כְּשֶׁיֵּשׁ חֲשָׁשׁוֹת.",
  "זַכֵּנִי לְקַבֵּל כָּל אִשָּׁה בְּחִיּוּךְ, בְּסַבְלָנוּת וּבְעַיִן טוֹבָה. עֲזֹר לִי לְהַקְשִׁיב לַטַּעַם שֶׁלָּהּ, לַצְּרָכִים שֶׁלָּהּ וְלַתַּקְצִיב שֶׁלָּהּ, וְלַעֲזֹר לָהּ לִמְצֹא בֶּגֶד שֶׁתַּרְגִּישׁ בּוֹ יָפָה, נִינֹחָה וּמְכֻבֶּדֶת. שֶׁתֵּצֵא מִכָּאן עִם חִיּוּךְ, בִּטָּחוֹן וְשִׂמְחָה לִקְרַאת הָאֵרוּעַ שֶׁלָּהּ.",
  "תֵּן לִי טַעַם טוֹב וְשִׁקּוּל דַּעַת בִּבְחִירַת הַשְּׂמָלוֹת, הַבַּדִּים, הַגְּזָרוֹת וְהַמִּדּוֹת. עֲזֹר לִי לְשַׁלֵּב יֹפִי, אֵיכוּת וּצְנִיעוּת, וּלְהַצִּיעַ בְּגָדִים שֶׁיִּהְיוּ רְאוּיִים לְרִגְעֵי הַשִּׂמְחָה שֶׁל הַנָּשִׁים שֶׁיָּבוֹאוּ אֵלַי. זַכֵּנִי לְיַעֵץ בְּיֹשֶׁר וּבְרַגִּישׁוּת, וְלָתֵת לְכָל אַחַת מָקוֹם לִבְחֹר בְּנַחַת.",
  "בָּרֵךְ אוֹתִי בְּסֵדֶר וּבְדִיּוּק בַּהַזְמָנוֹת, בַּמְּדִידוֹת, בַּתִּקּוּנִים וּבְמוֹעֲדֵי הַמְּסִירָה וְהַהַחְזָרָה. עֲזֹר לִי לִשְׁמֹר עַל הַבְּגָדִים נְקִיִּים, מְטֻפָּחִים וּמוּכָנִים בַּזְּמַן, וּלְנַהֵל אֶת הַמְּלַאי וְאֶת הַתַּשְׁלוּמִים בְּאַחֲרָיוּת. תֵּן לִי דִּבּוּר נָעִים וְלֵב רָגוּעַ גַּם כְּשֶׁיֵּשׁ עֹמֶס, אִחוּר אוֹ אִי־הֲבָנָה.",
  "שְׁלַח לִי לָקוֹחוֹת טוֹבוֹת, קְשָׁרִים טוֹבִים וּפַרְנָסָה טוֹבָה בְּכָבוֹד וּבְהֶתֵּר. עֲזֹר לִי לְקַבֵּל הַחְלָטוֹת נְכוֹנוֹת בַּהוֹצָאוֹת וּבַתִּמְחוּר, וְלִשְׂמֹחַ בַּחֵלֶק שֶׁלִּי. שֶׁתִּהְיֶה הַחֲנוּת הַזֹּאת מָקוֹם שֶׁל חֵן, נְדִיבוּת וּמָאוֹר פָּנִים, וְשֶׁהַבְּרָכָה שֶׁבָּהּ תָּבִיא נַחַת וְשִׂמְחָה גַּם לְבֵיתִי וּלְמִשְׁפַּחְתִּי. תּוֹדָה עַל הַזְּכוּת לִיצֹר, לַעֲבֹד וּלְשַׂמֵּחַ.",
];

function Ornament() {
  return (
    <div aria-hidden className="mx-auto my-10 flex items-center justify-center gap-4 text-champagne md:my-12">
      <span className="h-px w-14 bg-current opacity-60" />
      <span className="h-1.5 w-1.5 rotate-45 border border-current" />
      <span className="h-px w-14 bg-current opacity-60" />
    </div>
  );
}

export default function BlessingPage() {
  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <article className="px-6 pt-16 pb-24 md:pt-24 md:pb-32">
        <div className="mx-auto max-w-[40rem] text-center">
          <p className="eyebrow-he text-taupe">תְּפִלָּה אִישִׁית לְקֶרֶן לִפְתִיחַת הַחֲנוּת</p>
          <h1 className="display mt-6 text-[3.2rem] leading-tight md:text-[4.6rem]">יְהִי רָצוֹן</h1>
          <p className="mx-auto mt-4 max-w-sm text-[0.95rem] leading-[1.9] text-mocha">לְהַשְׂכָּרַת בִּגְדֵי יֻקְרָה צְנוּעִים לְנָשִׁים</p>
          <Ornament />
          <div className="space-y-8 md:space-y-10">
            {PARAGRAPHS.map((p) => (
              <p key={p.slice(0, 24)} className="display text-[1.28rem] leading-[2.15] text-espresso md:text-[1.45rem]">{p}</p>
            ))}
          </div>
          <Ornament />
          <p className="display text-[2.4rem] md:text-[2.8rem]">אָמֵן</p>
          <p className="mt-6 text-[0.9rem] text-taupe">
            <span className="display text-xl text-espresso">קרן</span> · <bdi className="latin">{brand.name}</bdi>
          </p>
          <Link href="/collection" className="btn-outline mt-14 inline-flex">לקולקציה</Link>
        </div>
      </article>
    </div>
  );
}
