import React, { useEffect, useState } from 'react';
import {
  Beef,
  Plus,
  Search,
  Printer,
  Download,
  Eye,
  CheckCircle2,
  AlertTriangle,
  History
} from 'lucide-react';
import { DeliProduct, DeliLabel, Store } from '../../types';
import { Badge } from '../common/Badge';
import { DateField } from '../common/DateField';
import { generateDeliLabelPDF } from '../../lib/pdfGenerator';

interface DeliViewProps {
  deliProducts: DeliProduct[];
  stores: Store[];
  onAddDeliProduct: (prod: Omit<DeliProduct, 'id'>) => Promise<void>;
  onSaveDeliLabel: (label: Omit<DeliLabel, 'id'>) => Promise<void>;
  deliLabelsHistory: DeliLabel[];
  subTab?: 'products' | 'create-label' | 'history';
}

export function DeliView({
  deliProducts,
  stores,
  onAddDeliProduct,
  onSaveDeliLabel,
  deliLabelsHistory,
  subTab = 'products'
}: DeliViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'products' | 'create-label' | 'history'>(subTab);

  useEffect(() => {
    setActiveSubTab(subTab);
  }, [subTab]);

  // Search filter
  const [search, setSearch] = useState('');

  // Selected for Label Generation
  const [selectedStoreId, setSelectedStoreId] = useState(stores[0]?.id || '');
  const [selectedProduct, setSelectedProduct] = useState<DeliProduct | null>(
    deliProducts[0] || null
  );
  const [weightKg, setWeightKg] = useState<number>(0.450);
  const [packedDate, setPackedDate] = useState(new Date().toISOString().split('T')[0]);
  const [useByDate, setUseByDate] = useState(
    new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );

  // Calculated Total Price
  const totalPrice = (selectedProduct?.pricePerKg || 0) * weightKg;

  // New Deli Product Modal
  const [isNewProdModalOpen, setIsNewProdModalOpen] = useState(false);
  const [newPLU, setNewPLU] = useState('');
  const [newName, setNewName] = useState('');
  const [newPricePerKg, setNewPricePerKg] = useState(12.99);
  const [newIngredients, setNewIngredients] = useState('');
  const [newAllergens, setNewAllergens] = useState('Milk, Mustard');

  const filteredProducts = deliProducts.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.productName.toLowerCase().includes(q) ||
      p.PLU.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q) ||
      p.itemCode.toLowerCase().includes(q)
    );
  });

  const handleGenerateAndDownloadPDF = async () => {
    if (!selectedProduct) return;

    const selectedStore = stores.find((s) => s.id === selectedStoreId);

    const pdfDoc = generateDeliLabelPDF({
      productName: selectedProduct.productName,
      PLU: selectedProduct.PLU,
      barcode: selectedProduct.barcode,
      ingredients: selectedProduct.ingredients,
      allergens: selectedProduct.allergens,
      pricePerKg: selectedProduct.pricePerKg,
      weightKg,
      totalPrice,
      packedDate,
      useByDate,
      storageInstructions: selectedProduct.storageInstructions,
      storeName: selectedStore?.storeName || 'Mieszko Deli'
    });

    pdfDoc.save(`DeliLabel_PLU${selectedProduct.PLU}_${Date.now()}.pdf`);

    // Record in history
    await onSaveDeliLabel({
      storeId: selectedStoreId,
      productId: selectedProduct.id,
      productName: selectedProduct.productName,
      weight: weightKg,
      pricePerKg: selectedProduct.pricePerKg,
      totalPrice,
      packedDate,
      useByDate,
      generatedAt: new Date().toISOString(),
      generatedBy: 'Head Office Deli Counter'
    });

    alert('Deli Label PDF successfully generated and saved to history!');
  };

  const handleCreateProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newPLU) return;

    await onAddDeliProduct({
      itemCode: `DELI-${newPLU}`,
      PLU: newPLU,
      barcode: `501000${newPLU}`,
      productName: newName,
      brand: 'Mieszko Deli',
      category: 'Fresh Meat & Charcuterie',
      pricePerKg: newPricePerKg,
      countryOfOrigin: 'Poland',
      ingredients: newIngredients || 'Pork Meat (92%), Salt, Spices, Preservative (E250)',
      allergens: newAllergens.split(',').map((s) => s.trim()).filter(Boolean),
      storageInstructions: 'Keep refrigerated below 5°C',
      shelfLife: '3 Days',
      useByRules: 'Packed Date + 3 Days',
      active: true
    });

    setIsNewProdModalOpen(false);
    setNewName('');
    setNewPLU('');
  };

  return (
    <div className="space-y-6">
      {/* Subtab Header */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Beef className="w-5 h-5 text-orange-600" />
          <h1 className="text-xl font-bold text-slate-900">Deli Counter Management</h1>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
          <button
            onClick={() => setActiveSubTab('products')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'products' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Deli Products
          </button>
          <button
            onClick={() => setActiveSubTab('create-label')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'create-label' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create Deli Label
          </button>
          <button
            onClick={() => setActiveSubTab('history')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'history' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Label History
          </button>
        </div>
      </div>

      {/* DELI PRODUCTS MASTER */}
      {activeSubTab === 'products' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Deli Products by Name, PLU, Barcode..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <button
              onClick={() => setIsNewProdModalOpen(true)}
              className="bg-orange-600 hover:bg-orange-500 text-white font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Deli Product</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] font-bold text-slate-500">
                <tr>
                  <th className="py-3 px-4">PLU</th>
                  <th className="py-3 px-4">Product Name</th>
                  <th className="py-3 px-4">Price / kg</th>
                  <th className="py-3 px-4">Origin</th>
                  <th className="py-3 px-4">Allergens</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">{p.PLU}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{p.productName}</p>
                      <p className="text-[11px] text-slate-500">BC: {p.barcode}</p>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">£{p.pricePerKg.toFixed(2)} / kg</td>
                    <td className="py-3 px-4 font-medium text-slate-600">{p.countryOfOrigin}</td>
                    <td className="py-3 px-4">
                      {p.allergens.map((a, idx) => (
                        <Badge key={idx} variant="red" className="mr-1">
                          {a}
                        </Badge>
                      ))}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedProduct(p);
                          setActiveSubTab('create-label');
                        }}
                        className="bg-orange-50 text-orange-700 hover:bg-orange-100 font-bold px-2.5 py-1 rounded border border-orange-200"
                      >
                        Print Label
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE DELI LABEL */}
      {activeSubTab === 'create-label' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-6 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Interactive Deli Weight & Label Calculator</h2>
              <p className="text-slate-500">Select product, weigh item, and generate compliant sticker label</p>
            </div>

            <button
              onClick={handleGenerateAndDownloadPDF}
              className="bg-orange-600 hover:bg-orange-500 text-white font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>Generate Label PDF</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Controls */}
            <div className="space-y-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Store Counter</label>
                <select
                  value={selectedStoreId}
                  onChange={(e) => setSelectedStoreId(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg font-medium"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.storeCode} - {s.storeName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Deli Product</label>
                <select
                  value={selectedProduct?.id || ''}
                  onChange={(e) => {
                    const found = deliProducts.find((dp) => dp.id === e.target.value);
                    if (found) setSelectedProduct(found);
                  }}
                  className="w-full p-2 border border-slate-200 rounded-lg font-medium"
                >
                  {deliProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      PLU {p.PLU} - {p.productName} (£{p.pricePerKg.toFixed(2)} / kg)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Scale Weight (kg) *</label>
                <input
                  type="number"
                  step="0.001"
                  value={weightKg}
                  onChange={(e) => setWeightKg(parseFloat(e.target.value) || 0.100)}
                  className="w-full p-2 border border-slate-200 rounded-lg text-lg font-black text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Packed Date</label>
                  <DateField value={packedDate} onChange={setPackedDate} />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Use By Date</label>
                  <DateField value={useByDate} onChange={setUseByDate} tone="danger" />
                </div>
              </div>
            </div>

            {/* Visual Deli Label Preview Box */}
            {selectedProduct && (
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-3">
                <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-orange-600" />
                  Live Sticker Label Preview (80mm x 100mm)
                </h3>

                <div className="bg-white border-2 border-slate-900 rounded-lg p-4 shadow-md max-w-xs mx-auto text-slate-900 space-y-2">
                  <div className="bg-slate-900 text-white font-bold text-[10px] py-1 text-center uppercase tracking-wider">
                    MIESZKO DELI COUNTER
                  </div>
                  <h4 className="font-black text-xs leading-snug">{selectedProduct.productName}</h4>

                  <div className="border border-slate-300 grid grid-cols-3 text-center text-[10px] divide-x divide-slate-300">
                    <div className="p-1">
                      <span className="block text-slate-400 font-bold">PRICE/KG</span>
                      <span className="font-bold">£{selectedProduct.pricePerKg.toFixed(2)}</span>
                    </div>
                    <div className="p-1">
                      <span className="block text-slate-400 font-bold">NET WT</span>
                      <span className="font-bold">{weightKg.toFixed(3)} kg</span>
                    </div>
                    <div className="p-1 bg-red-50 text-red-700">
                      <span className="block text-red-500 font-bold">TOTAL</span>
                      <span className="font-black text-xs">£{totalPrice.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="text-[10px] space-y-0.5">
                    <p>
                      <strong>Packed:</strong> {packedDate} | <strong className="text-red-600">USE BY: {useByDate}</strong>
                    </p>
                    <p className="text-slate-600">
                      <strong>Ingredients:</strong> {selectedProduct.ingredients}
                    </p>
                    {selectedProduct.allergens.length > 0 && (
                      <p className="text-red-700 font-bold">
                        ALLERGENS: {selectedProduct.allergens.join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="text-[10px] font-bold text-center border-t border-slate-200 pt-1">
                    PLU: {selectedProduct.PLU} | EAN: {selectedProduct.barcode}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LABEL HISTORY */}
      {activeSubTab === 'history' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
          <h2 className="font-bold text-slate-900 text-sm">Deli Counter Label Log History</h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {deliLabelsHistory.length === 0 ? (
              <div className="p-6 text-center text-slate-400 italic">No deli label records generated yet.</div>
            ) : (
              deliLabelsHistory.map((lbl) => (
                <div key={lbl.id} className="p-3 flex items-center justify-between hover:bg-slate-50">
                  <div>
                    <p className="font-bold text-slate-900">{lbl.productName}</p>
                    <p className="text-[11px] text-slate-500">
                      Weight: {lbl.weight.toFixed(3)} kg | Total: £{lbl.totalPrice.toFixed(2)}
                    </p>
                  </div>
                  <span className="text-slate-400 font-medium">{lbl.generatedAt.split('T')[0]}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
