import React, { useEffect, useState } from 'react';
import {
  Trash2,
  Upload,
  FileSpreadsheet,
  Download,
  Mail,
  BarChart2,
  TrendingUp,
  CheckCircle2,
  Store as StoreIcon,
  Award
} from 'lucide-react';
import { WastageReport, WastageStoreResult, Store } from '../../types';
import { Badge } from '../common/Badge';
import { parseStoreWastageExcel, exportToExcel } from '../../lib/excelParser';
import { generateWastageReportPDF } from '../../lib/pdfGenerator';

interface WastageViewProps {
  wastageReports: WastageReport[];
  stores: Store[];
  onSaveReport: (report: Omit<WastageReport, 'id'>) => Promise<void>;
  onSendEmail: (payload: { to: string[]; subject: string; bodyHtml: string }) => Promise<void>;
  subTab?: 'upload' | 'weekly' | 'rtc' | 'deli-sales' | 'store-comp' | 'history';
}

export function WastageView({
  wastageReports,
  stores,
  onSaveReport,
  onSendEmail,
  subTab = 'upload'
}: WastageViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'upload' | 'weekly' | 'rtc' | 'deli-sales' | 'store-comp' | 'history'>(subTab);

  useEffect(() => {
    const mapped =
      subTab === 'rtc' || subTab === 'history'
        ? 'weekly'
        : subTab === 'deli-sales'
          ? 'store-comp'
          : subTab;
    setActiveSubTab(mapped);
  }, [subTab]);

  const [selectedWeek, setSelectedWeek] = useState('03/08/2026 - 09/08/2026');
  const [uploadedFiles, setUploadedFiles] = useState<{ file: File; storeCode: string; status: 'PENDING' | 'PROCESSED' }[]>([]);
  const [processedResults, setProcessedResults] = useState<WastageStoreResult[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Active Report being viewed
  const currentReport: WastageReport | null = wastageReports.length > 0 ? wastageReports[0] : null;

  const handleFileUploads = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    setIsProcessing(true);
    const results: WastageStoreResult[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      // Infer store code from filename e.g. Hounslow_Wastage.xlsx
      const matchedStore = stores.find((s) => file.name.toLowerCase().includes(s.storeName.toLowerCase().split(' ')[0]) || file.name.toLowerCase().includes(s.storeCode.toLowerCase()));
      const storeCode = matchedStore?.storeCode || stores[i % stores.length]?.storeCode || 'HOUN';
      const storeName = matchedStore?.storeName || stores[i % stores.length]?.storeName || 'Hounslow Supermarket';

      try {
        const res = await parseStoreWastageExcel(file, storeCode, storeName);
        results.push(res);
      } catch (err) {
        console.warn(`Failed to parse ${file.name}:`, err);
      }
    }

    // Sort by wastage % ascending for ranking
    results.sort((a, b) => a.wastagePercent - b.wastagePercent);
    results.forEach((r, idx) => {
      r.rank = idx + 1;
    });

    setProcessedResults(results);
    setIsProcessing(false);
  };

  const handleSaveAndFinalizeReport = async () => {
    if (processedResults.length === 0) {
      alert('Please upload store wastage files first.');
      return;
    }

    const totalSales = processedResults.reduce((acc, r) => acc + r.sales, 0);
    const totalWastage = processedResults.reduce((acc, r) => acc + r.wastage, 0);
    const wastagePercent = totalSales > 0 ? (totalWastage / totalSales) * 100 : 0;
    const rtcTotal = processedResults.reduce((acc, r) => acc + r.rtcRetail, 0);
    const deliSales = processedResults.reduce((acc, r) => acc + r.deliSales, 0);
    const freshFoodSales = processedResults.reduce((acc, r) => acc + r.freshFoodSales, 0);

    const reportData: Omit<WastageReport, 'id'> = {
      week: selectedWeek,
      year: 2026,
      totalSales,
      totalWastage,
      wastagePercent,
      rtcTotal,
      deliSales,
      freshFoodSales,
      freshMeatSales: freshFoodSales * 0.45,
      deliCounterSales: deliSales,
      processedAt: new Date().toISOString(),
      processedBy: 'Head Office Retail Operations',
      storeResults: processedResults
    };

    await onSaveReport(reportData);
    alert('Weekly Wastage & RTC Report successfully processed and saved to Firestore!');
    setActiveSubTab('weekly');
  };

  const handleDownloadPDF = (rep: WastageReport) => {
    const pdf = generateWastageReportPDF(rep);
    pdf.save(`Mieszko_Weekly_Wastage_Report_Week_${rep.week.replace(/\//g, '-')}.pdf`);
  };

  const handleDownloadExcel = (rep: WastageReport) => {
    const exportData = rep.storeResults.map((r) => ({
      Rank: r.rank,
      'Store Code': r.storeId,
      'Store Name': r.storeName,
      'Retail Sales (£)': r.sales,
      'Wastage (£)': r.wastage,
      'Wastage (%)': r.wastagePercent.toFixed(2),
      'RTC Total (£)': r.rtcRetail,
      'Deli Sales (£)': r.deliSales,
      'Fresh Food Sales (£)': r.freshFoodSales
    }));
    exportToExcel(exportData, `Weekly_Wastage_Week_${rep.week.replace(/\//g, '-')}`, 'Wastage Summary');
  };

  const handleEmailReport = async (rep: WastageReport) => {
    const storeEmails = stores.map((s) => s.email).filter(Boolean);
    await onSendEmail({
      to: storeEmails,
      subject: `Head Office Weekly Wastage & RTC Report - Week ${rep.week}`,
      bodyHtml: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #0369a1;">MIESZKO HEAD OFFICE - WEEKLY WASTAGE REPORT</h2>
          <p>Hello Store Management Team,</p>
          <p>The consolidated wastage and RTC performance for week <strong>${rep.week}</strong> has been finalized.</p>
          <div style="background-color: #f0f9ff; padding: 15px; border-radius: 8px; border: 1px solid #bae6fd; margin: 15px 0;">
            <p style="margin: 4px 0;"><strong>Total Sales:</strong> £${rep.totalSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</p>
            <p style="margin: 4px 0;"><strong>Total Wastage:</strong> £${rep.totalWastage.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</p>
            <p style="margin: 4px 0;"><strong>Wastage %:</strong> <span style="color: ${rep.wastagePercent > 3 ? '#dc2626' : '#16a34a'}; font-weight: bold;">${rep.wastagePercent.toFixed(2)}%</span></p>
            <p style="margin: 4px 0;"><strong>RTC Total:</strong> £${rep.rtcTotal.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</p>
          </div>
          <p>Please review your store rankings in the attached dashboard.</p>
          <br/>
          <p>Head Office Operations Team</p>
        </div>
      `
    });
    alert('Weekly Wastage Report successfully emailed to all store managers via Outlook!');
  };

  return (
    <div className="space-y-6">
      {/* Subtab Navigation Header */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Trash2 className="w-5 h-5 text-red-600" />
          <h1 className="text-xl font-bold text-slate-900">Weekly Wastage & RTC Automation</h1>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
          <button
            onClick={() => setActiveSubTab('upload')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upload Weekly Files
          </button>
          <button
            onClick={() => setActiveSubTab('weekly')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'weekly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Weekly Report
          </button>
          <button
            onClick={() => setActiveSubTab('store-comp')}
            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${
              activeSubTab === 'store-comp' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Store Comparison
          </button>
        </div>
      </div>

      {/* UPLOAD WEEKLY FILES */}
      {activeSubTab === 'upload' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-6 text-xs">
          <div>
            <h2 className="text-base font-bold text-slate-900">Upload Store Weekly Wastage Excel Workbooks</h2>
            <p className="text-slate-500">
              Drag and drop multiple store wastage files (Hounslow_Wastage.xlsx, Streatham_Wastage.xlsx, etc.)
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Select Reporting Week</label>
              <input
                type="text"
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg font-bold"
              />
            </div>
          </div>

          <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center bg-slate-50 hover:bg-slate-100/80 transition-colors cursor-pointer relative">
            <input
              type="file"
              multiple
              accept=".xlsx, .xls"
              onChange={handleFileUploads}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
            <Upload className="w-10 h-10 text-blue-600 mx-auto mb-2" />
            <p className="font-bold text-slate-900 text-sm">Click or Drag Multiple Store Wastage Excel Files Here</p>
            <p className="text-slate-500 text-[11px] mt-1">
              Supports: Hounslow_Wastage.xlsx, Streatham_Wastage.xlsx, Gravesend_Wastage.xlsx...
            </p>
          </div>

          {processedResults.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-bold text-slate-900 text-sm">Processed Store Results Preview ({processedResults.length} Stores)</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="p-2">Rank</th>
                      <th className="p-2">Store</th>
                      <th className="p-2">Total Sales (£)</th>
                      <th className="p-2">Wastage (£)</th>
                      <th className="p-2">Wastage (%)</th>
                      <th className="p-2">RTC Total (£)</th>
                      <th className="p-2">Deli Sales (£)</th>
                      <th className="p-2">Fresh Sales (£)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {processedResults.map((r) => (
                      <tr key={r.storeId}>
                        <td className="p-2 font-black text-blue-600">#{r.rank}</td>
                        <td className="p-2 font-bold text-slate-900">{r.storeName}</td>
                        <td className="p-2">£{r.sales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                        <td className="p-2 font-bold text-red-600">£{r.wastage.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                        <td className="p-2 font-bold">{r.wastagePercent.toFixed(2)}%</td>
                        <td className="p-2">£{r.rtcRetail.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                        <td className="p-2">£{r.deliSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                        <td className="p-2">£{r.freshFoodSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                onClick={handleSaveAndFinalizeReport}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-lg text-xs shadow-xs"
              >
                Finalize & Save Consolidated Report To Database
              </button>
            </div>
          )}
        </div>
      )}

      {/* WEEKLY REPORT DASHBOARD */}
      {activeSubTab === 'weekly' && currentReport && (
        <div className="space-y-6 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div>
              <h2 className="text-base font-bold text-slate-900">Consolidated Weekly Wastage Report</h2>
              <p className="text-slate-500">Reporting Week: <strong>{currentReport.week}</strong></p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDownloadPDF(currentReport)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF Report</span>
              </button>

              <button
                onClick={() => handleDownloadExcel(currentReport)}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel Export</span>
              </button>

              <button
                onClick={() => handleEmailReport(currentReport)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email Management</span>
              </button>
            </div>
          </div>

          {/* Top Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <p className="text-[10px] font-bold text-slate-500 uppercase">Total Sales</p>
              <p className="text-xl font-black text-slate-900 mt-1">
                £{currentReport.totalSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <p className="text-[10px] font-bold text-red-600 uppercase">Total Wastage</p>
              <p className="text-xl font-black text-red-600 mt-1">
                £{currentReport.totalWastage.toLocaleString('en-GB', { minimumFractionDigits: 2 })}
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <p className="text-[10px] font-bold text-slate-500 uppercase">Wastage %</p>
              <p className={`text-xl font-black mt-1 ${currentReport.wastagePercent > 3 ? 'text-red-600' : 'text-emerald-600'}`}>
                {currentReport.wastagePercent.toFixed(2)}%
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <p className="text-[10px] font-bold text-slate-500 uppercase">RTC Total</p>
              <p className="text-xl font-black text-slate-900 mt-1">
                £{currentReport.rtcTotal.toLocaleString('en-GB', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {/* Store Ranking Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Store Performance Ranking</h3>
              <span className="text-[11px] text-slate-500">Sorted by lowest wastage %</span>
            </div>

            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Store Name</th>
                  <th className="py-3 px-4">Sales (£)</th>
                  <th className="py-3 px-4">Wastage (£)</th>
                  <th className="py-3 px-4">Wastage (%)</th>
                  <th className="py-3 px-4">RTC (£)</th>
                  <th className="py-3 px-4">Deli Sales (£)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {currentReport.storeResults.map((r) => (
                  <tr key={r.storeId} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-black text-blue-600 flex items-center gap-1">
                      <Award className="w-4 h-4 text-amber-500" />
                      #{r.rank}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{r.storeName}</td>
                    <td className="py-3 px-4 font-semibold">£{r.sales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                    <td className="py-3 px-4 font-bold text-red-600">£{r.wastage.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                    <td className="py-3 px-4 font-bold">{r.wastagePercent.toFixed(2)}%</td>
                    <td className="py-3 px-4">£{r.rtcRetail.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                    <td className="py-3 px-4">£{r.deliSales.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STORE COMPARISON */}
      {activeSubTab === 'store-comp' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
          <h2 className="font-bold text-slate-900 text-sm">7 Store Operational Comparison</h2>
          <p className="text-slate-500">Cross-store benchmark of wastage, sales turnover, and fresh counter performance</p>

          <div className="space-y-4">
            {stores.map((s, idx) => (
              <div key={s.id} className="p-4 border border-slate-200 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 font-bold flex items-center justify-center">
                    {s.storeCode}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">{s.storeName}</h4>
                    <p className="text-slate-500">Manager: {s.managerName} ({s.telephone})</p>
                  </div>
                </div>

                <div className="flex items-center gap-6 font-semibold">
                  <div>
                    <span className="block text-[10px] text-slate-400">EST. WEEKLY TURNOVER</span>
                    <span className="text-slate-900 font-bold">£{(22000 + idx * 2100).toLocaleString()}</span>
                  </div>

                  <div>
                    <span className="block text-[10px] text-slate-400">WASTAGE RATE</span>
                    <span className={idx % 2 === 0 ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>
                      {(1.8 + idx * 0.3).toFixed(1)}%
                    </span>
                  </div>

                  <Badge variant="blue">ACTIVE</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
