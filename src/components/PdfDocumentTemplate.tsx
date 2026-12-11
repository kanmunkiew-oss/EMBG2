import React from 'react';
import {
  OrderSummaryBreakdown,
  QuotationData,
  QuotationImage,
  QuotationItem,
  StandardRates,
} from '../types/costing';
import {
  calculateLaserSellingPriceThb,
  DEFAULT_LASER_RATES,
  formatCurrency,
  formatNumber,
  formatSizeWxH,
  getQuotationItemColors,
  getWorkTypeLabel,
} from '../utils/costCalculator';

export type PdfExportScope = 'both' | 'quotation' | 'cost_summary';

interface PdfDocumentTemplateProps {
  scope: PdfExportScope;
  quotation: QuotationData;
  orderSummary: OrderSummaryBreakdown;
  rates: StandardRates;
  generatedAtText?: string;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function estimateQuotationItemLines(item: QuotationItem): number {
  const colorLines = Math.max(1, getQuotationItemColors(item).length);
  const optionText = item.option || '';
  const explicitBreaks = optionText.split('\n').length;
  const wrappedLines = Math.ceil(optionText.length / 46);
  return Math.max(colorLines, explicitBreaks, wrappedLines, 1);
}

function chunkQuotationItemsByLineBudget(
  items: QuotationItem[],
  maxLinesPerPage: number
): QuotationItem[][] {
  if (items.length === 0) return [];
  const chunks: QuotationItem[][] = [];
  let currentChunk: QuotationItem[] = [];
  let currentLines = 0;

  for (const item of items) {
    const itemLines = estimateQuotationItemLines(item);
    if (currentChunk.length > 0 && currentLines + itemLines > maxLinesPerPage) {
      chunks.push(currentChunk);
      currentChunk = [item];
      currentLines = itemLines;
    } else {
      currentChunk.push(item);
      currentLines += itemLines;
    }
  }
  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }
  return chunks;
}

interface PageDescriptor {
  key: string;
  render: (pageNumber: number, totalPages: number) => React.ReactNode;
}

const PageFrame: React.FC<{
  pageNumber: number;
  totalPages: number;
  docLabel: string;
  generatedAtText: string;
  children: React.ReactNode;
}> = ({ pageNumber, totalPages, docLabel, generatedAtText, children }) => (
  <div
    data-pdf-page="true"
    style={{
      width: '1120px',
      height: '792px',
      backgroundColor: '#ffffff',
      color: '#0f172a',
      padding: '26px 34px 20px 34px',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      overflow: 'hidden',
      fontFamily: '"IBM Plex Sans Thai", "Anuphan", sans-serif',
    }}
  >
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      {children}
    </div>

    <div
      style={{
        marginTop: '10px',
        paddingTop: '8px',
        borderTop: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontSize: '10px',
        color: '#64748b',
      }}
    >
      <span>{docLabel}</span>
      <span>พิมพ์เมื่อ {generatedAtText}</span>
      <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
        หน้า {pageNumber} / {totalPages}
      </span>
    </div>
  </div>
);

export const PdfDocumentTemplate: React.FC<PdfDocumentTemplateProps> = ({
  scope,
  quotation,
  orderSummary,
  rates,
  generatedAtText,
}) => {
  const timestamp =
    generatedAtText ||
    new Date().toLocaleString('th-TH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  const fx = rates.fanatic.exchangeRate;
  const laserRates = rates.laser || DEFAULT_LASER_RATES;
  const combined = orderSummary.combined;
  const fq = combined.fanaticQuote;
  const isProfitable = fq.grossProfitPerPieceThb >= 0;

  const sumUsd = quotation.items.reduce((acc, item) => acc + (Number(item.usdPrice) || 0), 0);
  const sumThb = quotation.items.reduce((acc, item) => acc + (Number(item.thbPrice) || 0), 0);

  const hasSample = Boolean(quotation.sampleImage);
  const galleryImages = quotation.images || [];
  const hasAnyImages = hasSample || galleryImages.length > 0;
  const cleanNotes = (quotation.notes || '').trim();

  const pages: PageDescriptor[] = [];

  // =========================================================================
  // SECTION A: QUOTATION PAGES
  // =========================================================================
  if (scope === 'both' || scope === 'quotation') {
    const totalColorLines = quotation.items.reduce(
      (sum, item) => sum + estimateQuotationItemLines(item),
      0
    );
    const canFitSingleQuotationPage =
      (!hasAnyImages && totalColorLines <= 13 && cleanNotes.length <= 260) ||
      (hasAnyImages &&
        totalColorLines <= 6 &&
        galleryImages.length <= 3 &&
        cleanNotes.length <= 180);

    const renderQuotationHeader = (subtitle?: string) => (
      <>
        <div
          style={{
            backgroundColor: '#FFFF00',
            border: '1.5px solid #1e293b',
            padding: '7px 14px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontFamily: '"Anuphan", "IBM Plex Sans Thai", sans-serif',
              fontSize: '19px',
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: '#020617',
              lineHeight: 1.2,
            }}
          >
            QUOTATION{subtitle ? ` — ${subtitle}` : ''}
          </div>
        </div>

        <div
          style={{
            marginTop: '10px',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
              <div>
                <span style={{ color: '#475569', fontWeight: 600 }}>Date: </span>
                <span style={{ color: '#0f172a', fontWeight: 600 }}>
                  {quotation.dateText || '-'}
                </span>
              </div>
              <div>
                <span style={{ color: '#475569', fontWeight: 600 }}>Ref / Style: </span>
                <span
                  style={{
                    color: '#0f172a',
                    fontWeight: 600,
                    fontFamily: '"IBM Plex Mono", monospace',
                  }}
                >
                  {quotation.referenceCode || '-'}
                </span>
              </div>
            </div>
            <div>
              <span style={{ color: '#475569', fontWeight: 600 }}>Attn: </span>
              <span style={{ color: '#0f172a', fontWeight: 600 }}>
                {quotation.attn || '-'}
              </span>
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid #1e293b',
              backgroundColor: '#e2e8f0',
              padding: '4px 14px',
              fontFamily: '"IBM Plex Mono", monospace',
              fontSize: '12px',
              fontWeight: 700,
              color: '#0f172a',
              whiteSpace: 'nowrap',
            }}
          >
            Rate: 1 USD = {fx} THB
          </div>
        </div>
      </>
    );

    const renderQuotationTable = (rows: QuotationItem[], showTotalFooter: boolean) => (
      <table
        style={{
          width: '100%',
          marginTop: '8px',
          borderCollapse: 'collapse',
          border: '1.5px solid #1e293b',
          fontSize: '11.5px',
          tableLayout: 'fixed',
        }}
      >
        <thead>
          <tr style={{ backgroundColor: '#FFFF00', color: '#020617', fontWeight: 700 }}>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '40px', textAlign: 'center' }}>
              No.
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '82px', textAlign: 'center' }}>
              Artwork
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 8px', textAlign: 'center' }}>
              Option
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '96px', textAlign: 'center' }}>
              Item MA
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '124px', textAlign: 'center' }}>
              Type Pantone
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '88px', textAlign: 'center' }}>
              Size (cm)
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '74px', textAlign: 'center' }}>
              Stitches
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '74px', textAlign: 'center' }}>
              USD ($)
            </th>
            <th style={{ border: '1px solid #1e293b', padding: '6px 4px', width: '78px', textAlign: 'center' }}>
              THB (฿)
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={9}
                style={{
                  border: '1px solid #1e293b',
                  padding: '16px 8px',
                  textAlign: 'center',
                  color: '#64748b',
                }}
              >
                -
              </td>
            </tr>
          ) : (
            rows.map((item) => {
              const colors = getQuotationItemColors(item);
              return (
              <tr key={item.id} style={{ backgroundColor: '#ffffff' }}>
              <td
                style={{
                  border: '1px solid #1e293b',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                }}
              >
                {item.no || ''}
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontWeight: 600,
                  wordBreak: 'break-word',
                }}
              >
                {item.style || '-'}
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  padding: '5px 8px',
                  textAlign: 'left',
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word',
                  lineHeight: 1.4,
                }}
              >
                {item.option || '-'}
              </td>
              <td
                colSpan={2}
                style={{
                  border: '1px solid #1e293b',
                  padding: 0,
                  verticalAlign: 'top',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                  {colors.map((colorEntry, colorIdx) => {
                    const isLastColor = colorIdx === colors.length - 1;
                    return (
                      <div
                        key={colorEntry.id}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '96px 124px',
                          borderBottom: isLastColor ? 'none' : '1px solid #cbd5e1',
                          flex: colors.length === 1 ? 1 : undefined,
                        }}
                      >
                        <div
                          style={{
                            borderRight: '1px solid #1e293b',
                            padding: '4px 5px',
                            textAlign: 'center',
                            wordBreak: 'break-word',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '3px',
                          }}
                        >
                          {colors.length > 1 && (
                            <span
                              style={{
                                fontFamily: '"IBM Plex Mono", monospace',
                                fontSize: '9.5px',
                                color: '#64748b',
                                fontWeight: 600,
                              }}
                            >
                              {colorIdx + 1}.
                            </span>
                          )}
                          <span>{colorEntry.itemMa || '-'}</span>
                        </div>
                        <div
                          style={{
                            padding: '4px 5px',
                            textAlign: 'center',
                            wordBreak: 'break-word',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {colorEntry.typePanton || '-'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                }}
              >
                {item.sizeCm || '-'}
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                }}
              >
                {item.stitches ? formatNumber(item.stitches) : '-'}
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  backgroundColor: '#f1f5f9',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontWeight: 600,
                }}
              >
                {item.usdPrice ? item.usdPrice.toFixed(3) : '-'}
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  backgroundColor: '#f1f5f9',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontWeight: 600,
                }}
              >
                {item.thbPrice ? formatCurrency(item.thbPrice, 2) : '-'}
              </td>
            </tr>
            );
          })
          )}
        </tbody>
        {showTotalFooter && (
          <tfoot>
            <tr>
              <td colSpan={6} style={{ borderTop: '1px solid #1e293b', backgroundColor: '#ffffff' }} />
              <td
                style={{
                  border: '1px solid #1e293b',
                  backgroundColor: '#475569',
                  color: '#ffffff',
                  padding: '6px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontWeight: 700,
                }}
              >
                Total
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  backgroundColor: '#475569',
                  color: '#ffffff',
                  padding: '6px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontWeight: 700,
                }}
              >
                {sumUsd.toFixed(sumUsd % 1 === 0 ? 2 : 3).replace(/0$/, '')}
              </td>
              <td
                style={{
                  border: '1px solid #1e293b',
                  backgroundColor: '#475569',
                  color: '#ffffff',
                  padding: '6px 4px',
                  textAlign: 'center',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontWeight: 700,
                }}
              >
                {formatCurrency(sumThb, 2)}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    );

    const cleanIssuerName = (quotation.issuerName || '').trim();

    const renderNotesBlock = (maxLines = 4) => (
      <div
        style={{
          marginTop: '12px',
          borderTop: '1.5px solid #1e293b',
          paddingTop: '8px',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '24px',
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.02em',
              color: '#1e293b',
            }}
          >
            Notes &amp; Job Details
          </div>
          <div
            style={{
              marginTop: '4px',
              fontSize: '11.5px',
              lineHeight: 1.5,
              color: '#0f172a',
              whiteSpace: 'pre-wrap',
              maxHeight: `${maxLines * 20}px`,
              overflow: 'hidden',
            }}
          >
            {cleanNotes || '-'}
          </div>
        </div>

        <div
          style={{
            width: '235px',
            flexShrink: 0,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#1e293b' }}>
            Quoted By
          </div>
          <div
            style={{
              height: '44px',
              borderBottom: '1px solid #1e293b',
              marginTop: '4px',
            }}
          />
          <div style={{ marginTop: '5px', fontSize: '11.5px', fontWeight: 600, color: '#0f172a' }}>
            ( {cleanIssuerName || '........................................'} )
          </div>
          <div style={{ marginTop: '2px', fontSize: '10.5px', color: '#475569' }}>
            Date: {quotation.dateText || '....../....../......'}
          </div>
        </div>
      </div>
    );

    if (canFitSingleQuotationPage) {
      pages.push({
        key: 'quotation-single',
        render: (pageNumber, totalPages) => (
          <PageFrame
            pageNumber={pageNumber}
            totalPages={totalPages}
            docLabel={`Quotation${quotation.referenceCode ? ` · ${quotation.referenceCode}` : ''}`}
            generatedAtText={timestamp}
          >
            {renderQuotationHeader()}
            {renderQuotationTable(quotation.items, true)}

            {hasAnyImages && (
              <div
                style={{
                  marginTop: '14px',
                  display: 'flex',
                  gap: '14px',
                  alignItems: 'stretch',
                }}
              >
                {quotation.sampleImage && (
                  <div
                    style={{
                      width: '235px',
                      flexShrink: 0,
                      border: '1.5px solid #1e293b',
                      backgroundColor: '#ffffff',
                      padding: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div
                      style={{
                        height: '175px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      <img
                        src={quotation.sampleImage.dataUrl}
                        alt={quotation.sampleImage.caption || 'Sample Garment'}
                        style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                      />
                    </div>
                    <div
                      style={{
                        marginTop: '6px',
                        paddingTop: '5px',
                        borderTop: '1px solid #e2e8f0',
                        textAlign: 'center',
                        fontSize: '11px',
                        fontWeight: 600,
                        color: '#1e293b',
                      }}
                    >
                      {quotation.sampleImage.caption || 'Sample Garment'}
                    </div>
                  </div>
                )}

                {galleryImages.length > 0 && (
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: 'grid',
                      gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, galleryImages.length))}, minmax(0, 1fr))`,
                      gap: '12px',
                    }}
                  >
                    {galleryImages.map((img, idx) => (
                      <div
                        key={img.id}
                        style={{
                          border: '1px solid #94a3b8',
                          borderRadius: '6px',
                          backgroundColor: '#ffffff',
                          padding: '8px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                        }}
                      >
                        <div
                          style={{
                            height: '175px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden',
                          }}
                        >
                          <img
                            src={img.dataUrl}
                            alt={img.caption || `Artwork ${idx + 1}`}
                            style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                          />
                        </div>
                        <div
                          style={{
                            marginTop: '6px',
                            paddingTop: '5px',
                            borderTop: '1px solid #e2e8f0',
                            textAlign: 'center',
                            fontSize: '11px',
                            fontWeight: 600,
                            color: '#1e293b',
                          }}
                        >
                          {img.caption || `Artwork ${idx + 1}`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {renderNotesBlock(hasAnyImages ? 3 : 5)}
          </PageFrame>
        ),
      });
    } else {
      const tableChunks = chunkQuotationItemsByLineBudget(quotation.items, 14);
      if (tableChunks.length === 0) {
        tableChunks.push([]);
      }

      tableChunks.forEach((chunk, idx) => {
        const isLastTablePage = idx === tableChunks.length - 1;
        pages.push({
          key: `quotation-table-${idx}`,
          render: (pageNumber, totalPages) => (
            <PageFrame
              pageNumber={pageNumber}
              totalPages={totalPages}
              docLabel={`Quotation${quotation.referenceCode ? ` · ${quotation.referenceCode}` : ''}`}
              generatedAtText={timestamp}
            >
              {renderQuotationHeader(tableChunks.length > 1 ? `Page ${idx + 1}/${tableChunks.length}` : undefined)}
              {renderQuotationTable(chunk, isLastTablePage)}
              {isLastTablePage && !hasAnyImages && renderNotesBlock(6)}
            </PageFrame>
          ),
        });
      });

      if (hasAnyImages) {
        const imageChunks: QuotationImage[][] =
          galleryImages.length > 0 ? chunkArray(galleryImages, 6) : [[]];

        imageChunks.forEach((imgChunk, idx) => {
          const isFirstImagePage = idx === 0;
          const isLastImagePage = idx === imageChunks.length - 1;
          pages.push({
            key: `quotation-images-${idx}`,
            render: (pageNumber, totalPages) => (
              <PageFrame
                pageNumber={pageNumber}
                totalPages={totalPages}
                docLabel={`Quotation — Artwork & Attachments${quotation.referenceCode ? ` · ${quotation.referenceCode}` : ''}`}
                generatedAtText={timestamp}
              >
                {renderQuotationHeader('Sample & Artwork Details')}

                <div
                  style={{
                    marginTop: '14px',
                    display: 'flex',
                    gap: '14px',
                    alignItems: 'stretch',
                    flex: 1,
                    minHeight: 0,
                  }}
                >
                  {isFirstImagePage && quotation.sampleImage && (
                    <div
                      style={{
                        width: '250px',
                        flexShrink: 0,
                        border: '1.5px solid #1e293b',
                        backgroundColor: '#ffffff',
                        padding: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div
                        style={{
                          flex: 1,
                          minHeight: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}
                      >
                        <img
                          src={quotation.sampleImage.dataUrl}
                          alt={quotation.sampleImage.caption || 'Sample Garment'}
                          style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      </div>
                      <div
                        style={{
                          marginTop: '8px',
                          paddingTop: '6px',
                          borderTop: '1px solid #e2e8f0',
                          textAlign: 'center',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          color: '#1e293b',
                        }}
                      >
                        {quotation.sampleImage.caption || 'Sample Garment'}
                      </div>
                    </div>
                  )}

                  {imgChunk.length > 0 && (
                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                        gridAutoRows: imgChunk.length > 3 ? 'minmax(0, 1fr)' : '260px',
                        gap: '12px',
                      }}
                    >
                      {imgChunk.map((img, imgIdx) => (
                        <div
                          key={img.id}
                          style={{
                            border: '1px solid #94a3b8',
                            borderRadius: '6px',
                            backgroundColor: '#ffffff',
                            padding: '8px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            minHeight: 0,
                          }}
                        >
                          <div
                            style={{
                              flex: 1,
                              minHeight: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden',
                            }}
                          >
                            <img
                              src={img.dataUrl}
                              alt={img.caption || `Artwork ${idx * 6 + imgIdx + 1}`}
                              style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                            />
                          </div>
                          <div
                            style={{
                              marginTop: '6px',
                              paddingTop: '5px',
                              borderTop: '1px solid #e2e8f0',
                              textAlign: 'center',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: '#1e293b',
                            }}
                          >
                            {img.caption || `Artwork ${idx * 6 + imgIdx + 1}`}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {isLastImagePage && renderNotesBlock(4)}
              </PageFrame>
            ),
          });
        });
      }
    }
  }

  // =========================================================================
  // SECTION B: COST SUMMARY PAGES
  // =========================================================================
  if (scope === 'both' || scope === 'cost_summary') {
    const showRowsInline = orderSummary.rows.length <= 5;
    const isSingleLaser =
      orderSummary.rows.length === 1 && orderSummary.rows[0]?.item.workType === 'laser';
    const hasMultipleRows = orderSummary.rows.length > 1;
    const unitSuffix = hasMultipleRows ? 'บ./ชุด' : 'บ./ชิ้น';

    pages.push({
      key: 'cost-summary-main',
      render: (pageNumber, totalPages) => (
        <PageFrame
          pageNumber={pageNumber}
          totalPages={totalPages}
          docLabel={`สรุปต้นทุนการผลิตและผลกำไร (Cost Summary)${quotation.referenceCode ? ` · ${quotation.referenceCode}` : ''}`}
          generatedAtText={timestamp}
        >
          {/* Executive Header */}
          <div
            style={{
              backgroundColor: '#0f172a',
              color: '#ffffff',
              borderRadius: '8px',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: '"Anuphan", "IBM Plex Sans Thai", sans-serif',
                  fontSize: '17px',
                  fontWeight: 700,
                  lineHeight: 1.25,
                }}
              >
                ใบสรุปต้นทุนการผลิตและราคาขาย (Embroidery Cost Summary)
              </div>
              <div style={{ marginTop: '3px', fontSize: '11.5px', color: '#cbd5e1' }}>
                จำนวน {orderSummary.rowCount} รายการ · รวม {formatNumber(orderSummary.totalStitchesPerUnitSum)} ฝีเข็ม · อัตราแลกเปลี่ยน 1$ = {fx} บาท
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '11.5px', color: '#e2e8f0', lineHeight: 1.45 }}>
              <div>
                <span style={{ color: '#94a3b8' }}>Date: </span>
                <span style={{ fontWeight: 600 }}>{quotation.dateText || '-'}</span>
                {quotation.referenceCode ? (
                  <>
                    <span style={{ color: '#94a3b8' }}> · Ref: </span>
                    <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                      {quotation.referenceCode}
                    </span>
                  </>
                ) : null}
              </div>
              {quotation.attn ? (
                <div>
                  <span style={{ color: '#94a3b8' }}>Attn: </span>
                  <span style={{ fontWeight: 600 }}>{quotation.attn}</span>
                </div>
              ) : null}
            </div>
          </div>

          {/* 3 Primary KPI Cards */}
          <div
            style={{
              marginTop: '12px',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '12px',
            }}
          >
            {/* Card 1: Selling Price */}
            <div
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                backgroundColor: '#eff6ff',
                padding: '10px 14px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#1e40af' }}>
                {hasMultipleRows
                  ? 'ราคาขายรวมต่อชุด (เรท Fanatic)'
                  : isSingleLaser
                  ? 'ราคาขายงานเลเซอร์'
                  : 'ราคาขายเรท Fanatic'}
              </div>
              <div style={{ marginTop: '3px', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <span
                  style={{
                    fontFamily: '"IBM Plex Mono", monospace',
                    fontSize: '23px',
                    fontWeight: 700,
                    color: '#1d4ed8',
                  }}
                >
                  {formatCurrency(fq.totalThbPerPiece, 3)}
                </span>
                <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#3b82f6' }}>{unitSuffix}</span>
              </div>
              <div
                style={{
                  marginTop: '3px',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontSize: '11px',
                  color: '#334155',
                }}
              >
                ${fq.totalUsdPerPiece.toFixed(3)} · รวมทั้งออเดอร์ {formatCurrency(fq.totalThbOrder)} บ. (${formatCurrency(fq.totalUsdOrder, 2)})
              </div>
            </div>

            {/* Card 2: Production Cost */}
            <div
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                backgroundColor: '#f8fafc',
                padding: '10px 14px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#475569' }}>
                {isSingleLaser
                  ? 'ต้นทุนผลิตต่อชิ้น (งานเลเซอร์)'
                  : `ต้นทุนผลิตสุทธิ (รวมโสหุ้ย ${rates.markupPercent}%)`}
              </div>
              <div style={{ marginTop: '3px', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <span
                  style={{
                    fontFamily: '"IBM Plex Mono", monospace',
                    fontSize: '23px',
                    fontWeight: 700,
                    color: '#0f172a',
                  }}
                >
                  {formatCurrency(combined.grandTotalPerPiece)}
                </span>
                <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b' }}>{unitSuffix}</span>
              </div>
              <div
                style={{
                  marginTop: '3px',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontSize: '11px',
                  color: '#334155',
                }}
              >
                ต้นทุนรวมทั้งออเดอร์ {formatCurrency(combined.grandTotalOrder)} บาท
              </div>
            </div>

            {/* Card 3: Gross Profit */}
            <div
              style={{
                border: `1px solid ${isProfitable ? '#a7f3d0' : '#fecaca'}`,
                borderRadius: '8px',
                backgroundColor: isProfitable ? '#ecfdf5' : '#fef2f2',
                padding: '10px 14px',
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: isProfitable ? '#065f46' : '#991b1b',
                }}
              >
                {isProfitable ? 'กำไรขั้นต้นประมาณการ' : 'ขาดทุนประมาณการ'}
              </div>
              <div style={{ marginTop: '3px', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <span
                  style={{
                    fontFamily: '"IBM Plex Mono", monospace',
                    fontSize: '23px',
                    fontWeight: 700,
                    color: isProfitable ? '#047857' : '#dc2626',
                  }}
                >
                  {isProfitable ? '+' : ''}
                  {formatCurrency(fq.grossProfitPerPieceThb)}
                </span>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 600,
                    color: isProfitable ? '#059669' : '#dc2626',
                  }}
                >
                  {unitSuffix}
                </span>
              </div>
              <div
                style={{
                  marginTop: '3px',
                  fontFamily: '"IBM Plex Mono", monospace',
                  fontSize: '11px',
                  color: isProfitable ? '#065f46' : '#991b1b',
                  fontWeight: 600,
                }}
              >
                Margin {fq.grossMarginPct.toFixed(1)}% · รวม {isProfitable ? '+' : ''}
                {formatCurrency(fq.grossProfitTotalThb)} บาท
              </div>
            </div>
          </div>

          {/* Cost Composition Stacked Bar */}
          <div
            style={{
              marginTop: '10px',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '8px 14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '11px',
                color: '#334155',
                marginBottom: '6px',
              }}
            >
              <span style={{ fontWeight: 600 }}>สัดส่วนโครงสร้างต้นทุนการผลิต 4 หมวด</span>
              <div style={{ display: 'flex', gap: '14px', fontFamily: '"IBM Plex Mono", monospace' }}>
                <span>
                  <span style={{ display: 'inline-block', width: '8px', height: '8px', backgroundColor: '#2563eb', borderRadius: '2px', marginRight: '5px' }} />
                  วัตถุดิบ {combined.shares.materialPct.toFixed(1)}%
                </span>
                <span>
                  <span style={{ display: 'inline-block', width: '8px', height: '8px', backgroundColor: '#0d9488', borderRadius: '2px', marginRight: '5px' }} />
                  ค่าแรงงาน {combined.shares.laborPct.toFixed(1)}%
                </span>
                <span>
                  <span style={{ display: 'inline-block', width: '8px', height: '8px', backgroundColor: '#f59e0b', borderRadius: '2px', marginRight: '5px' }} />
                  ค่าใช้จ่ายผลิต {combined.shares.overheadPct.toFixed(1)}%
                </span>
                <span>
                  <span style={{ display: 'inline-block', width: '8px', height: '8px', backgroundColor: '#475569', borderRadius: '2px', marginRight: '5px' }} />
                  โสหุ้ย {combined.shares.markupPct.toFixed(1)}%
                </span>
              </div>
            </div>
            <div
              style={{
                display: 'flex',
                height: '9px',
                width: '100%',
                borderRadius: '999px',
                overflow: 'hidden',
                backgroundColor: '#f1f5f9',
              }}
            >
              <div style={{ width: `${combined.shares.materialPct}%`, backgroundColor: '#2563eb' }} />
              <div style={{ width: `${combined.shares.laborPct}%`, backgroundColor: '#0d9488' }} />
              <div style={{ width: `${combined.shares.overheadPct}%`, backgroundColor: '#f59e0b' }} />
              <div style={{ width: `${combined.shares.markupPct}%`, backgroundColor: '#475569' }} />
            </div>
          </div>

          {/* 2-Column Body: Left 4-Category Table | Right Per-Row Summary & Machine Parameters */}
          <div
            style={{
              marginTop: '12px',
              display: 'grid',
              gridTemplateColumns: '1.28fr 0.92fr',
              gap: '14px',
              flex: 1,
              minHeight: 0,
              alignItems: 'start',
            }}
          >
            {/* Left: 4-Category Cost Breakdown Table */}
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1', color: '#475569' }}>
                    <th style={{ padding: '6px 10px', textAlign: 'left', fontWeight: 700 }}>
                      หมวดหมู่ / รายการต้นทุน 4 หมวด
                    </th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600 }}>สูตร / เรท</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>
                      {hasMultipleRows ? 'ต่อชุด (บ.)' : 'ต่อชิ้น (บ.)'}
                    </th>
                    <th style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 700 }}>
                      ทั้งออเดอร์ (บ.)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <td colSpan={4} style={{ padding: '4px 10px', fontWeight: 700, color: '#1e293b', fontSize: '10.5px' }}>
                      หมวดที่ 1: ต้นทุนวัตถุดิบ
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '4px 10px 4px 18px', color: '#334155' }}>ไหมบน</td>
                    <td style={{ padding: '4px 8px', fontFamily: '"IBM Plex Mono", monospace', color: '#64748b', fontSize: '10px' }}>
                      {rates.upperThreadRate} บ./หลา
                    </td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.upperThreadPerPiece, 4)}
                    </td>
                    <td style={{ padding: '4px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.upperThreadTotal)}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '4px 10px 4px 18px', color: '#334155' }}>ไหมล่าง</td>
                    <td style={{ padding: '4px 8px', fontFamily: '"IBM Plex Mono", monospace', color: '#64748b', fontSize: '10px' }}>
                      {rates.lowerThreadRate} บ./หลา
                    </td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.lowerThreadPerPiece, 4)}
                    </td>
                    <td style={{ padding: '4px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.lowerThreadTotal)}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '4px 10px 4px 18px', color: '#334155' }}>วีราเน่</td>
                    <td style={{ padding: '4px 8px', fontFamily: '"IBM Plex Mono", monospace', color: '#64748b', fontSize: '10px' }}>
                      {rates.backingRate} บ./หลา
                    </td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.backingPerPiece, 2)}
                    </td>
                    <td style={{ padding: '4px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.backingTotal)}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '4px 10px 4px 18px', color: '#334155' }}>วีราเน่ฟิวส์</td>
                    <td style={{ padding: '4px 8px', fontFamily: '"IBM Plex Mono", monospace', color: '#64748b', fontSize: '10px' }}>
                      {rates.fusibleBackingRate ?? 15} บ./หลา
                    </td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.fusibleBackingPerPiece ?? 0, 2)}
                    </td>
                    <td style={{ padding: '4px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.fusibleBackingTotal ?? 0)}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '4px 10px 4px 18px', color: '#334155' }}>โฟมรองปัก</td>
                    <td style={{ padding: '4px 8px', fontFamily: '"IBM Plex Mono", monospace', color: '#64748b', fontSize: '10px' }}>
                      {rates.foamRate} บ./หลา
                    </td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.foamPerPiece, 4)}
                    </td>
                    <td style={{ padding: '4px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.foamTotal)}
                    </td>
                  </tr>
                  <tr style={{ backgroundColor: '#eff6ff', borderBottom: '1px solid #cbd5e1', fontWeight: 700 }}>
                    <td style={{ padding: '5px 10px', color: '#1e3a8a' }}>รวมหมวดที่ 1 (วัตถุดิบ)</td>
                    <td style={{ padding: '5px 8px', fontSize: '10px', color: '#475569', fontWeight: 500 }}>รวม 5 รายการ</td>
                    <td style={{ padding: '5px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.totalMaterialPerPiece)}
                    </td>
                    <td style={{ padding: '5px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.material.totalMaterialOrder)}
                    </td>
                  </tr>

                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <td colSpan={4} style={{ padding: '4px 10px', fontWeight: 700, color: '#1e293b', fontSize: '10.5px' }}>
                      หมวดที่ 2: ต้นทุนค่าแรงงาน ({formatCurrency(combined.dailyLaborCost)} บ./วัน)
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '5px 10px 5px 18px', fontWeight: 600 }}>
                      {isSingleLaser
                        ? `ค่าแรงงานเลเซอร์ (${formatNumber(laserRates.output8Hr)} ชิ้น/วัน)`
                        : `ค่าแรงปัก (${formatNumber(combined.stitches)} ฝีเข็ม)`}
                    </td>
                    <td style={{ padding: '5px 8px', fontSize: '10px', color: '#64748b' }}>
                      {isSingleLaser
                        ? `${formatCurrency(laserRates.dailyLabor8Hr)} ÷ ${formatNumber(laserRates.output8Hr)}`
                        : rates.laborCalcMode === 'machine_cycle'
                        ? 'ตามรอบเครื่องจักรจริง'
                        : `${rates.laborRatePer1kStitches} บ./1k`}
                    </td>
                    <td style={{ padding: '5px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                      {formatCurrency(combined.laborPerPiece)}
                    </td>
                    <td style={{ padding: '5px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                      {formatCurrency(combined.laborTotalOrder)}
                    </td>
                  </tr>

                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <td colSpan={4} style={{ padding: '4px 10px', fontWeight: 700, color: '#1e293b', fontSize: '10.5px' }}>
                      {isSingleLaser
                        ? `หมวดที่ 3: ค่าเสื่อมเครื่องเลเซอร์ (${formatCurrency(combined.dailyDepreciation)} บ./วัน)`
                        : `หมวดที่ 3: ค่าใช้จ่ายผลิต (ค่าไฟ ${formatCurrency(rates.electricityPerDay)} + ค่าเสื่อม ${formatCurrency(combined.dailyDepreciation)} บ./วัน)`}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #cbd5e1' }}>
                    <td style={{ padding: '5px 10px 5px 18px', fontWeight: 600 }}>
                      {isSingleLaser ? 'ค่าเสื่อมเครื่องเลเซอร์' : 'ค่าใช้จ่ายเครื่องจักรเฉลี่ย'}
                    </td>
                    <td style={{ padding: '5px 8px', fontSize: '10px', color: '#64748b' }}>
                      {isSingleLaser
                        ? `${formatCurrency(laserRates.dailyDepreciation)} ÷ ${formatNumber(laserRates.output8Hr)}`
                        : rates.overheadMode === 'fixed'
                        ? `คงที่ ${rates.overheadPerPiece} บ./ตัว`
                        : 'ตามรอบเครื่องจักรจริง'}
                    </td>
                    <td style={{ padding: '5px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                      {formatCurrency(combined.overheadPerPieceApplied, 4)}
                    </td>
                    <td style={{ padding: '5px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                      {formatCurrency(combined.overheadTotalOrder)}
                    </td>
                  </tr>

                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontWeight: 700 }}>
                    <td style={{ padding: '5px 10px', color: '#0f172a' }}>รวมต้นทุนพื้นฐาน (1+2+3)</td>
                    <td style={{ padding: '5px 8px', fontSize: '10px', color: '#64748b', fontWeight: 500 }}>ก่อนค่าโสหุ้ย</td>
                    <td style={{ padding: '5px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.subtotalPerPiece)}
                    </td>
                    <td style={{ padding: '5px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(combined.subtotalOrder)}
                    </td>
                  </tr>

                  <tr style={{ borderBottom: '1px solid #1e293b' }}>
                    <td style={{ padding: '5px 10px', fontWeight: 600 }}>
                      หมวดที่ 4: ค่าโสหุ้ย (+{rates.markupPercent}%)
                    </td>
                    <td style={{ padding: '5px 8px', fontSize: '10px', color: '#64748b' }}>
                      พื้นฐาน × {rates.markupPercent}%
                    </td>
                    <td style={{ padding: '5px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                      {formatCurrency(combined.markupPerPiece)}
                    </td>
                    <td style={{ padding: '5px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                      {formatCurrency(combined.markupTotalOrder)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                    <td style={{ padding: '7px 10px', fontWeight: 700 }}>ต้นทุนการผลิตสุทธิทั้งหมด</td>
                    <td style={{ padding: '7px 8px', fontFamily: '"IBM Plex Mono", monospace', fontSize: '10px', color: '#cbd5e1' }}>
                      (1+2+3) × {(1 + rates.markupPercent / 100).toFixed(2)}
                    </td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontSize: '13px', fontWeight: 700, color: '#93c5fd' }}>
                      {formatCurrency(combined.grandTotalPerPiece)}
                    </td>
                    <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontSize: '13px', fontWeight: 700 }}>
                      {formatCurrency(combined.grandTotalOrder)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Right: Per-Row Summary + Machine/Rates Config Snapshot */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {showRowsInline ? (
                <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
                  <div
                    style={{
                      backgroundColor: '#f1f5f9',
                      borderBottom: '1px solid #cbd5e1',
                      padding: '6px 10px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#334155',
                    }}
                  >
                    สรุปแยกแต่ละรายการ ({orderSummary.rowCount} แถว)
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                        <th style={{ padding: '5px 8px', textAlign: 'left' }}>รายการ</th>
                        <th style={{ padding: '5px 4px', textAlign: 'right' }}>จำนวน</th>
                        <th style={{ padding: '5px 4px', textAlign: 'right' }}>ทุน/ชิ้น</th>
                        <th style={{ padding: '5px 4px', textAlign: 'right' }}>ขาย/ชิ้น</th>
                        <th style={{ padding: '5px 8px', textAlign: 'right' }}>กำไร/ชิ้น</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orderSummary.rows.map(({ item, breakdown: rb }, idx) => {
                        const rowProfitable = rb.fanaticQuote.grossProfitPerPieceThb >= 0;
                        return (
                          <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '5px 8px', maxWidth: '145px' }}>
                              <div style={{ fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                #{idx + 1} {getWorkTypeLabel(item.workType)} - {item.orderName.trim() || `รายการที่ ${idx + 1}`}
                              </div>
                              <div style={{ fontSize: '9.5px', color: '#64748b', fontFamily: '"IBM Plex Mono", monospace' }}>
                                {formatSizeWxH(item) === '-' ? 'ไม่ระบุขนาด' : `${formatSizeWxH(item)} ซม.`} ·{' '}
                                {item.workType === 'laser' ? 'Laser' : `${formatNumber(rb.stitches)} ฝีเข็ม`}
                              </div>
                            </td>
                            <td style={{ padding: '5px 4px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                              {formatNumber(rb.quantity)}
                            </td>
                            <td style={{ padding: '5px 4px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                              {formatCurrency(rb.grandTotalPerPiece)}
                            </td>
                            <td style={{ padding: '5px 4px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600, color: '#1d4ed8' }}>
                              {formatCurrency(rb.fanaticQuote.totalThbPerPiece, 2)}
                            </td>
                            <td
                              style={{
                                padding: '5px 8px',
                                textAlign: 'right',
                                fontFamily: '"IBM Plex Mono", monospace',
                                fontWeight: 700,
                                color: rowProfitable ? '#047857' : '#dc2626',
                              }}
                            >
                              {rowProfitable ? '+' : ''}
                              {formatCurrency(rb.fanaticQuote.grossProfitPerPieceThb)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div
                  style={{
                    border: '1px solid #bfdbfe',
                    backgroundColor: '#eff6ff',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    fontSize: '11.5px',
                    color: '#1e3a8a',
                  }}
                >
                  มีรายการงานปักทั้งหมด <strong>{orderSummary.rowCount} แถว</strong> — ตารางสรุปต้นทุนและกำไรแยกแต่ละแถวแสดงครบถ้วนในหน้าถัดไป
                </div>
              )}

              {/* Standard Machine & Costing Rates Snapshot */}
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
                <div
                  style={{
                    backgroundColor: '#f1f5f9',
                    borderBottom: '1px solid #cbd5e1',
                    padding: '6px 10px',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#334155',
                  }}
                >
                  ตัวแปรเครื่องจักรและเรทมาตรฐานที่ใช้คำนวณ
                </div>
                <div
                  style={{
                    padding: '8px 10px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '6px 12px',
                    fontSize: '10.5px',
                    color: '#334155',
                  }}
                >
                  <div>
                    <span style={{ color: '#64748b' }}>เครื่องจักร: </span>
                    <strong style={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {rates.machineHeads} หัว · {rates.machineRpm} RPM
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>สูญเสีย/เวลาเตรียม: </span>
                    <strong style={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {rates.downtimePercent}% / {rates.manualTimeMinutes} นาที
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>พนักงาน/วัน: </span>
                    <strong style={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {rates.workersCount} คน × {rates.dailyWagePerWorker} บ.
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>เวลาทำงาน/วัน: </span>
                    <strong style={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {rates.workingMinutesPerDay} นาที
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>ค่าไฟ/ค่าเครื่อง: </span>
                    <strong style={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {rates.electricityPerDay} บ./วัน · {formatNumber(rates.machinePrice)} บ.
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>เรทเลเซอร์ (8 ชม.): </span>
                    <strong style={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                      {formatCurrency(calculateLaserSellingPriceThb(laserRates), 3)} บ./ชิ้น
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </PageFrame>
      ),
    });

    if (!showRowsInline) {
      const rowChunks = chunkArray(orderSummary.rows, 11);
      rowChunks.forEach((chunk, chunkIdx) => {
        const isLastChunk = chunkIdx === rowChunks.length - 1;
        pages.push({
          key: `cost-summary-rows-${chunkIdx}`,
          render: (pageNumber, totalPages) => (
            <PageFrame
              pageNumber={pageNumber}
              totalPages={totalPages}
              docLabel={`สรุปต้นทุนแยกแต่ละรายการ (หน้า ${chunkIdx + 1}/${rowChunks.length})${quotation.referenceCode ? ` · ${quotation.referenceCode}` : ''}`}
              generatedAtText={timestamp}
            >
              <div
                style={{
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  borderRadius: '8px',
                  padding: '10px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div style={{ fontFamily: '"Anuphan", sans-serif', fontSize: '15px', fontWeight: 700 }}>
                  รายละเอียดต้นทุนและกำไรแยกตามรายการ ({orderSummary.rowCount} รายการ)
                </div>
                <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: '11.5px', color: '#cbd5e1' }}>
                  1 USD = {fx} THB · ค่าโสหุ้ย {rates.markupPercent}%
                </div>
              </div>

              <div style={{ marginTop: '12px', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1', color: '#475569' }}>
                      <th style={{ padding: '7px 8px', textAlign: 'center', width: '34px' }}>#</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left' }}>ประเภท / ชื่องาน / ขนาด</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ฝีเข็ม</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>จำนวน</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>วัตถุดิบ/ชิ้น</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>แรงงาน+ผลิต</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ต้นทุนสุทธิ/ชิ้น</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ขาย (USD)</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ขาย (THB)</th>
                      <th style={{ padding: '7px 10px', textAlign: 'right' }}>กำไร/ชิ้น (Margin)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chunk.map(({ item, breakdown: rb }, idx) => {
                      const globalIdx = chunkIdx * 11 + idx;
                      const rowProfit = rb.fanaticQuote.grossProfitPerPieceThb >= 0;
                      return (
                        <tr key={item.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '6px 8px', textAlign: 'center', fontFamily: '"IBM Plex Mono", monospace', color: '#64748b' }}>
                            {globalIdx + 1}
                          </td>
                          <td style={{ padding: '6px 8px' }}>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>
                              <span style={{ color: '#1d4ed8' }}>{getWorkTypeLabel(item.workType)}</span> -{' '}
                              {item.orderName.trim() || `รายการที่ ${globalIdx + 1}`}
                            </div>
                            <div style={{ fontSize: '10px', color: '#64748b', fontFamily: '"IBM Plex Mono", monospace' }}>
                              {formatSizeWxH(item) === '-' ? 'ไม่ระบุขนาด' : `${formatSizeWxH(item)} ซม.`}
                            </div>
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                            {item.workType === 'laser' ? '-' : formatNumber(rb.stitches)}
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                            {formatNumber(rb.quantity)}
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                            {formatCurrency(rb.material.totalMaterialPerPiece)}
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                            {formatCurrency(rb.laborPerPiece + rb.overheadPerPieceApplied)}
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 700 }}>
                            {formatCurrency(rb.grandTotalPerPiece)}
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', color: '#1d4ed8' }}>
                            ${rb.fanaticQuote.totalUsdPerPiece.toFixed(3)}
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', fontWeight: 700, color: '#1d4ed8' }}>
                            {formatCurrency(rb.fanaticQuote.totalThbPerPiece, 2)}
                          </td>
                          <td
                            style={{
                              padding: '6px 10px',
                              textAlign: 'right',
                              fontFamily: '"IBM Plex Mono", monospace',
                              fontWeight: 700,
                              color: rowProfit ? '#047857' : '#dc2626',
                            }}
                          >
                            {rowProfit ? '+' : ''}
                            {formatCurrency(rb.fanaticQuote.grossProfitPerPieceThb)} ({rb.fanaticQuote.grossMarginPct.toFixed(1)}%)
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {isLastChunk && (
                    <tfoot>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', fontWeight: 700 }}>
                        <td colSpan={4} style={{ padding: '8px 10px' }}>
                          รวมทั้งออเดอร์ ({orderSummary.rowCount} รายการ)
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                          {formatCurrency(combined.material.totalMaterialOrder)}
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace' }}>
                          {formatCurrency(combined.laborTotalOrder + combined.overheadTotalOrder)}
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', color: '#93c5fd' }}>
                          {formatCurrency(combined.grandTotalOrder)} บ.
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', color: '#fcd34d' }}>
                          ${formatCurrency(fq.totalUsdOrder, 2)}
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', color: '#fcd34d' }}>
                          {formatCurrency(fq.totalThbOrder)} บ.
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: '"IBM Plex Mono", monospace', color: '#6ee7b7' }}>
                          {isProfitable ? '+' : ''}
                          {formatCurrency(fq.grossProfitTotalThb)} บ. ({fq.grossMarginPct.toFixed(1)}%)
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </PageFrame>
          ),
        });
      });
    }
  }

  const totalPages = pages.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {pages.map((p, idx) => (
        <React.Fragment key={p.key}>{p.render(idx + 1, totalPages)}</React.Fragment>
      ))}
    </div>
  );
};
