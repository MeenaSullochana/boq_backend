import mongoose from 'mongoose';

const lineItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    categoryLabel: { type: String, default: '' },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
    specification: { type: String, required: true },
    brand: { type: String, default: '' },
    image: { type: String, default: '' },
    unit: { type: String, default: 'Nos' },
    /** none | W_H | W_D | W_H_D — from formula sheet */
    formulaType: { type: String, enum: ['none', 'W_H', 'W_D', 'W_H_D'], default: 'none' },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    depth: { type: Number, default: 0 },
    /** Always 1 on BOQ sheet — kept for layout compatibility */
    nos: { type: Number, default: 1 },
    /** User-entered quantity (Amount = quantity × formula × rate) */
    quantity: { type: Number, default: 1 },
    /** Gross before deductions = quantity × formula area */
    grossQty: { type: Number, default: 0 },
    /**
     * Size deductions (door / window openings).
     * Excel style: nos is usually negative (e.g. -1), qty = nos × W × H/D.
     * Net billed qty = grossQty + Σ(deduction.qty), then × rate.
     */
    deductions: [
      {
        label: { type: String, default: 'Deduction' },
        nos: { type: Number, default: -1 },
        width: { type: Number, default: 0 },
        height: { type: Number, default: 0 },
        depth: { type: Number, default: 0 },
        qty: { type: Number, default: 0 },
      },
    ],
    /** Billed net qty after deductions */
    qty: { type: Number, default: 1 },
    rate: { type: Number, required: true },
    amount: { type: Number, required: true },
    remarks: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
    /**
     * item = product/spec row
     * heading = main section banner (e.g. A. MD Cabin)
     * subheading = nested banner under a heading
     */
    rowType: {
      type: String,
      enum: ['item', 'heading', 'subheading'],
      default: 'item',
    },
    /** true for heading / subheading — kept for older BOQs */
    isSectionHeader: { type: Boolean, default: false },
  },
  { _id: true }
);

const boqSchema = new mongoose.Schema(
  {
    billNo: { type: String, unique: true },
    title: { type: String, default: 'FESTON INTERIOR WORKS COSTING' },
    clientName: { type: String, required: true },
    location: { type: String, default: '' },
    kindAttn: { type: String, default: '' },
    billDate: { type: Date, default: Date.now },
    items: [lineItemSchema],
    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    totalWithoutGst: { type: Number, default: 0 },
    applyGst: { type: Boolean, default: false },
    gstPercent: { type: Number, default: 18 },
    gstAmount: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    gstExtra: { type: Boolean, default: false },
    notes: {
      type: [String],
      default: [
        'Final BOQ will be shared after final 3D.',
        'Work Duration 30 Days.',
        'Actuals will be claimed while billing.',
        'AC, and brought out items like sofas, Electrical, Lighting, Painting, Back Light Logo are currently not considered.',
        'PO Compulsory Need From Client Side.',
      ],
    },
    paymentTerms: {
      type: [String],
      default: [
        '3D Design advance 10%',
        'Production Advance 60%',
        'Material reach at site 30%',
        'After completion of work 10%',
      ],
    },
    status: {
      type: String,
      enum: ['draft', 'final', 'sent'],
      default: 'final',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

async function nextBillNo(Model, year = new Date().getFullYear()) {
  const prefix = `OI-${year}-`;
  const latest = await Model.findOne({ billNo: new RegExp(`^${prefix}`) })
    .sort({ billNo: -1 })
    .select('billNo')
    .lean();

  let seq = 1;
  if (latest?.billNo) {
    const n = Number(String(latest.billNo).split('-').pop());
    if (Number.isFinite(n) && n >= 0) seq = n + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

boqSchema.pre('save', async function assignBillNo() {
  if (this.billNo) return;
  this.billNo = await nextBillNo(this.constructor);
});

export { nextBillNo };
export default mongoose.model('BOQ', boqSchema);
