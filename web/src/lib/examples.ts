// Real-world scenarios shown on the home page and offered as one-tap templates in the invoice form.
export type Example = {
  id: string;
  who: string;          // the kind of seller
  title: string;        // short card title
  story: string;        // the trust problem, in one or two sentences
  proof: string;        // what the ProofPay receipt shows
  emoji: string;
  invoice: { merchantName: string; description: string; amount: string; token: "QIE" | "QUSDC"; terms: string };
  evidence: string;     // what the seller would attach as fulfillment
};

export const EXAMPLES: Example[] = [
  {
    id: "sneakers",
    who: "Instagram & WhatsApp vendors",
    title: "Sneakers sold through DMs",
    emoji: "👟",
    story: "A buyer in Abuja pays a Lagos vendor they found on Instagram. Classic fear: “What if I pay and nothing comes?”",
    proof: "The payment, the waybill number the vendor signed and the buyer's confirmation, all on one public receipt.",
    invoice: { merchantName: "Kicks by Tolu", description: "Nike Air Force 1, white, size 43", amount: "45", token: "QUSDC", terms: "Ships in 24h via GIG Logistics, Lagos → Abuja" },
    evidence: "GIG Logistics waybill GIG-58213, dispatched 2 Dec",
  },
  {
    id: "freelance",
    who: "Freelancers & agencies",
    title: "Logo design for a startup",
    emoji: "🎨",
    story: "A designer delivers files, then the client goes quiet or claims nothing was sent.",
    proof: "A hash of the delivered files, signed by the designer, and the client's on-chain sign-off.",
    invoice: { merchantName: "Studio Ada", description: "Brand logo pack: 3 concepts, final SVG/PNG files", amount: "150", token: "QUSDC", terms: "Final files within 5 working days via Google Drive" },
    evidence: "Final files delivered: logo-pack-v3.zip (SHA-256 recorded)",
  },
  {
    id: "phones",
    who: "Gadget sellers",
    title: "iPhone from a Computer Village dealer",
    emoji: "📱",
    story: "High-value item, buyer far away. Both sides need proof of what was agreed and what was handed over.",
    proof: "The exact model and IMEI committed at invoice time, matched against the seller's delivery claim.",
    invoice: { merchantName: "Ikeja Gadget Hub", description: "iPhone 13, 128 GB, blue, UK used", amount: "320", token: "QUSDC", terms: "Doorstep delivery in Lagos within 48h, 7-day swap warranty" },
    evidence: "Delivered to customer, IMEI 35 391811 523904 2, rider: Femi",
  },
  {
    id: "catering",
    who: "Event & service businesses",
    title: "Small chops for a birthday",
    emoji: "🎉",
    story: "The caterer takes payment upfront; on the day, the customer disputes quantity.",
    proof: "The agreed order and terms are fixed on-chain, so a dispute is against what both sides signed.",
    invoice: { merchantName: "Mama Nkechi Catering", description: "Small chops for 50 guests: puff-puff, samosa, spring rolls, chicken", amount: "25", token: "QIE", terms: "Delivered to venue by 2pm on the event day" },
    evidence: "Delivered 1:40pm, 50 packs, photo of setup hashed",
  },
];

export const exampleById = (id: string | null | undefined) => EXAMPLES.find(e => e.id === id);
