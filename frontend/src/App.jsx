import { useState, useRef } from "react";
import "./App.css";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

function App() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const reportRef = useRef(null);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setResult(null);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Please select a file first");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("http://127.0.0.1:8000/predict", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      const data = await response.json();

      if (data.status === "error") {
        throw new Error(data.message || "Backend processing error");
      }

      setResult(data);
    } catch (err) {
      setError(err.message || "Error connecting to backend");
      console.error("Backend error:", err);
    } finally {
      setLoading(false);
    }
  };

  // Helper function to format confidence properly
  const getConfidenceValue = (confidence) => {
    if (!confidence && confidence !== 0) return "N/A";

    // If confidence is already > 100, it was multiplied. Divide back
    if (confidence > 100) {
      return Math.round(confidence).toFixed(0);
    }

    // If it's between 0-1, multiply by 100
    if (confidence <= 1) {
      return Math.round(confidence * 100).toFixed(0);
    }

    // Otherwise it's already 0-100
    return Math.round(confidence).toFixed(0);
  };

  // Get model interpretation text
  const getModelInterpretation = (modelName, score) => {
    if (score === null || score === undefined) {
      return "Model output unavailable";
    }

    const numScore = Number(score);

    if (modelName.toLowerCase().includes("forgery")) {
      if (numScore < 0.3) return "Very low manipulation probability → Document likely genuine";
      if (numScore < 0.5) return "Low manipulation probability → Likely authentic";
      if (numScore < 0.7) return "Moderate manipulation detected → Some suspicion warranted";
      return "High manipulation probability → Document likely forged";
    }

    if (modelName.toLowerCase().includes("comofod")) {
      if (numScore < 0.3) return "No compression artifacts detected → Document appears genuine";
      if (numScore < 0.5) return "Minimal tampering indicators";
      if (numScore < 0.7) return "Possible copy-move forgery detected";
      return "Strong evidence of tampering/copy-move forgery";
    }

    if (modelName.toLowerCase().includes("embedding")) {
      if (numScore < 0.2) return "No anomalous handwriting patterns detected";
      if (numScore < 0.5) return "Minimal handwriting inconsistencies";
      if (numScore < 0.7) return "Some handwriting anomalies detected";
      return "Significant handwriting inconsistencies detected";
    }

    return "Analysis score: " + numScore.toFixed(4);
  };

  // Get color based on status
  const getStatusColor = (status) => {
    if (status === "REAL") return { bg: "#d4edda", text: "#155724", icon: "" };
    if (status === "FAKE") return { bg: "#f8d7da", text: "#721c24", icon: "" };
    if (status === "SUSPICIOUS") return { bg: "#fff3cd", text: "#856404", icon: "" };
    return { bg: "#e7f3ff", text: "#004085", icon: "" };
  };

  // Get decision vote interpretation
  const getVoteInterpretation = (votes, total) => {
    if (total === 0) return "No model predictions available";
    if (votes === 0) return `All ${total} model${total > 1 ? "s" : ""} agree the document is authentic. No evidence of tampering detected.`;
    if (votes === total) return `All ${total} model${total > 1 ? "s" : ""} flag the document as suspicious. Strong evidence of forgery detected.`;
    return `${votes} out of ${total} model${total > 1 ? "s" : ""} flag potential issues. Mixed verdict - manual review recommended.`;
  };

  // Generate PDF report
  const generatePDFReport = async () => {
    if (!reportRef.current) return;

    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        logging: false,
        backgroundColor: "#ffffff",
      });

      const imgWidth = 210; // A4 width in mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      const pdf = new jsPDF("p", "mm", "a4");

      let heightLeft = imgHeight;
      let position = 0;

      const imgData = canvas.toDataURL("image/png");

      while (heightLeft >= 0) {
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= 297; // A4 height
        if (heightLeft >= 0) {
          pdf.addPage();
          position = -imgHeight;
        }
      }

      pdf.save(`MedForge_Report_${new Date().getTime()}.pdf`);
    } catch (err) {
      alert("Error generating PDF: " + err.message);
      console.error(err);
    }
  };

  // Render PDF analysis component
  const renderPDFAnalysis = () => {
    if (!result?.pdf_analysis) return null;

    const analysis = result.pdf_analysis;
    const metadata = analysis.metadata || {};
    const metadataAnalysis = analysis.metadata_analysis || {};
    const structure = analysis.structure || {};

    return (
      <div style={styles.sectionCard}>
        <h3 style={styles.sectionTitle}>PDF Analysis Details</h3>

        {/* Metadata Section */}
        <div style={{
          ...styles.modelCard,
          marginBottom: "20px",
          borderLeft: "4px solid #007bff"
        }}>
          <h4 style={{ ...styles.modelName, marginBottom: "12px" }}>Document Metadata</h4>
          
          <div style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "12px",
            fontSize: "14px"
          }}>
            {metadata.creator && (
              <div>
                <span style={{ fontWeight: "600", color: "#333" }}>Creator:</span>
                <p style={{ margin: "4px 0 0 0", color: "#666" }}>{metadata.creator}</p>
              </div>
            )}
            {metadata.producer && (
              <div>
                <span style={{ fontWeight: "600", color: "#333" }}>Producer:</span>
                <p style={{ margin: "4px 0 0 0", color: "#666" }}>{metadata.producer}</p>
              </div>
            )}
            {metadata.creation_date && (
              <div>
                <span style={{ fontWeight: "600", color: "#333" }}>Created:</span>
                <p style={{ margin: "4px 0 0 0", color: "#666" }}>{metadata.creation_date}</p>
              </div>
            )}
            {metadata.modification_date && (
              <div>
                <span style={{ fontWeight: "600", color: "#333" }}>Modified:</span>
                <p style={{ margin: "4px 0 0 0", color: "#666" }}>{metadata.modification_date}</p>
              </div>
            )}
            {metadata.num_pages && (
              <div>
                <span style={{ fontWeight: "600", color: "#333" }}>Pages:</span>
                <p style={{ margin: "4px 0 0 0", color: "#666" }}>{metadata.num_pages}</p>
              </div>
            )}
          </div>
        </div>

        {/* Metadata Analysis Section */}
        {Object.keys(metadataAnalysis).length > 0 && (
          <div style={{
            ...styles.modelCard,
            marginBottom: "20px",
            borderLeft: "4px solid #ffc107"
          }}>
            <h4 style={{ ...styles.modelName, marginBottom: "12px" }}>Metadata Risk Assessment</h4>
            
            <div style={{ marginBottom: "12px" }}>
              <span style={{ fontWeight: "600", color: "#333" }}>Risk Level:</span>
              <span style={{
                display: "inline-block",
                marginLeft: "8px",
                padding: "4px 12px",
                borderRadius: "4px",
                backgroundColor: metadataAnalysis.risk_level === "HIGH" ? "#ffebee" : 
                                 metadataAnalysis.risk_level === "MEDIUM" ? "#fff3cd" : "#e8f5e9",
                color: metadataAnalysis.risk_level === "HIGH" ? "#c62828" : 
                       metadataAnalysis.risk_level === "MEDIUM" ? "#856404" : "#2e7d32",
                fontWeight: "600"
              }}>
                {metadataAnalysis.risk_level || "Unknown"}
              </span>
            </div>

            {metadataAnalysis.reasons && metadataAnalysis.reasons.length > 0 && (
              <div>
                <span style={{ fontWeight: "600", color: "#333" }}>Suspicious Indicators:</span>
                <ul style={{ marginTop: "8px", paddingLeft: "20px", color: "#666" }}>
                  {metadataAnalysis.reasons.map((reason, idx) => (
                    <li key={idx} style={{ marginBottom: "4px" }}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Structure Analysis Section */}
        {Object.keys(structure).length > 0 && (
          <div style={{
            ...styles.modelCard,
            borderLeft: "4px solid #17a2b8"
          }}>
            <h4 style={{ ...styles.modelName, marginBottom: "12px" }}>PDF Structure Analysis</h4>
            
            <div style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "12px",
              fontSize: "14px"
            }}>
              {structure.num_pages && (
                <div>
                  <span style={{ fontWeight: "600", color: "#333" }}>Total Pages:</span>
                  <p style={{ margin: "4px 0 0 0", color: "#666" }}>{structure.num_pages}</p>
                </div>
              )}
              {structure.is_encrypted !== undefined && (
                <div>
                  <span style={{ fontWeight: "600", color: "#333" }}>Encrypted:</span>
                  <p style={{ margin: "4px 0 0 0", color: "#666" }}>
                    {structure.is_encrypted ? "Yes" : "No"}
                  </p>
                </div>
              )}
            </div>

            {structure.notes && structure.notes.length > 0 && (
              <div style={{ marginTop: "12px" }}>
                <span style={{ fontWeight: "600", color: "#333" }}>Notes:</span>
                <ul style={{ marginTop: "8px", paddingLeft: "20px", color: "#666" }}>
                  {structure.notes.map((note, idx) => (
                    <li key={idx} style={{ marginBottom: "4px" }}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Analysis Scores */}
        {(analysis.metadata_score !== undefined || analysis.structural_anomaly_score !== undefined) && (
          <div style={{
            marginTop: "20px",
            padding: "12px",
            backgroundColor: "#f8f9fa",
            borderRadius: "4px"
          }}>
            <p style={{ fontWeight: "600", color: "#333", marginBottom: "8px" }}>Analysis Scores:</p>
            {analysis.metadata_score !== undefined && (
              <div style={{ marginBottom: "8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span>Metadata Analysis Score:</span>
                  <span style={{ fontWeight: "600" }}>{(analysis.metadata_score * 100).toFixed(2)}%</span>
                </div>
                <div style={{
                  ...styles.progressBar,
                  height: "8px",
                  width: "100%",
                  backgroundColor: `rgba(0, 123, 255, ${analysis.metadata_score})`
                }} />
              </div>
            )}
            {analysis.structural_anomaly_score !== undefined && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span>Structural Anomaly Score:</span>
                  <span style={{ fontWeight: "600" }}>{(analysis.structural_anomaly_score * 100).toFixed(2)}%</span>
                </div>
                <div style={{
                  ...styles.progressBar,
                  height: "8px",
                  width: "100%",
                  backgroundColor: `rgba(23, 162, 184, ${analysis.structural_anomaly_score})`
                }} />
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Render model breakdown component
  const renderModelBreakdown = () => {
    if (!result?.models) return null;

    const models = [
      {
        name: "Forgery Detection Model",
        key: "forgery",
        description: "MobileNetV2 - Detects manipulation and copy-paste forgery",
      },
      {
        name: "CoMoFoD Model",
        key: "comofod",
        description: "VGG16 + ELA - Detects compression artifacts and tampering",
      },
      {
        name: "Handwriting Embedding Model",
        key: "embedding",
        description: "Detects anomalies in handwriting patterns",
      },
    ];

    return (
      <div style={styles.sectionCard}>
        <h3 style={styles.sectionTitle}>Model Analysis Breakdown</h3>

        <div style={styles.modelsContainer}>
          {models.map((model) => {
            const score = result.models[model.key];
            const hasScore = score !== null && score !== undefined;
            const numScore = hasScore ? Number(score) : null;

            return (
              <div key={model.key} style={styles.modelCard}>
                <div style={styles.modelHeader}>
                  <h4 style={styles.modelName}>{model.name}</h4>
                  <span style={styles.modelKey}>
                    {model.key === "forgery" && "M1"}
                    {model.key === "comofod" && "M2"}
                    {model.key === "embedding" && "M3"}
                  </span>
                </div>

                <p style={styles.modelDescription}>{model.description}</p>

                {hasScore && (
                  <>
                    <div style={styles.scoreDisplay}>
                      <span style={styles.scoreLabel}>Prediction Score:</span>
                      <span style={styles.scoreValue}>{numScore.toFixed(4)}</span>
                    </div>

                    <div style={styles.progressBarContainer}>
                      <div
                        style={{
                          ...styles.progressBar,
                          width: `${numScore * 100}%`,
                          backgroundColor:
                            numScore < 0.33 ? "#28a745" : numScore < 0.66 ? "#ffc107" : "#dc3545",
                        }}
                      />
                    </div>

                    <div style={styles.interpretationBox}>
                      <p style={styles.interpretationText}>
                        {getModelInterpretation(model.name, numScore)}
                      </p>
                    </div>
                  </>
                )}

                {!hasScore && (
                  <div style={styles.naBox}>
                    <p style={styles.naText}>Model output not available</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Render processing summary
  const renderProcessingSummary = () => {
    const isPDF = result?.file_type === "pdf";
    
    let steps;
    if (isPDF) {
      steps = [
        { icon: "→", text: "File received and validated" },
        { icon: "→", text: "File type detected: PDF" },
        { icon: "→", text: "PDF type analysis: " + (result?.pdf_type || "Unknown") },
        { icon: "→", text: "Metadata and structure extraction completed" },
        result?.pdf_type === "scanned" ? { icon: "→", text: "Scanned pages converted to images" } : null,
        result?.pdf_type === "scanned" ? { icon: "→", text: "Image analysis models executed" } : null,
      ].filter(Boolean);
    } else {
      steps = [
        { icon: "→", text: "File received and validated" },
        { icon: "→", text: "File type detected" },
        { icon: "→", text: "Model predictions executed (Forgery, CoMoFoD, Embedding)" },
        { icon: "→", text: "OCR text extraction completed" },
        result?.heatmap_path ? { icon: "→", text: "Heatmap visualization generated" } : null,
      ].filter(Boolean);
    }

    return (
      <div style={styles.sectionCard}>
        <h3 style={styles.sectionTitle}>Processing Summary</h3>

        <div style={styles.stepsContainer}>
          {steps.map((step, idx) => (
            <div key={idx} style={styles.stepItem}>
              <span style={styles.stepIcon}>{step.icon}</span>
              <span style={styles.stepText}>{step.text}</span>
              <span style={styles.checkmark}>✓</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Render final decision section
  const renderFinalDecision = () => {
    const votes = result?.verdict_votes ?? 0;
    const total = result?.verdict_votes_total ?? 0;
    const isPDF = result?.file_type === "pdf";

    return (
      <div style={styles.sectionCard}>
        <h3 style={styles.sectionTitle}>Final Decision (Model Voting)</h3>

        {isPDF ? (
          // PDF Analysis Voting
          <div>
            {result?.models?.metadata_analysis !== undefined && (
              <div style={styles.voteItem}>
                <span style={styles.voteModel}>Metadata Analysis</span>
                <span
                  style={{
                    ...styles.voteResult,
                    backgroundColor:
                      result.models.metadata_analysis > 0.5 ? "#ffebee" : "#e8f5e9",
                    color: result.models.metadata_analysis > 0.5 ? "#c62828" : "#2e7d32",
                  }}
                >
                  {result.models.metadata_analysis > 0.5 ? "SUSPICIOUS" : "REAL"}
                </span>
              </div>
            )}

            {result?.models?.structure_analysis !== undefined && (
              <div style={styles.voteItem}>
                <span style={styles.voteModel}>Structure Analysis</span>
                <span
                  style={{
                    ...styles.voteResult,
                    backgroundColor:
                      result.models.structure_analysis > 0.5 ? "#ffebee" : "#e8f5e9",
                    color: result.models.structure_analysis > 0.5 ? "#c62828" : "#2e7d32",
                  }}
                >
                  {result.models.structure_analysis > 0.5 ? "SUSPICIOUS" : "REAL"}
                </span>
              </div>
            )}
          </div>
        ) : (
          // Image Analysis Voting
          <div style={styles.votingContainer}>
            {result?.models?.forgery !== undefined && (
              <div style={styles.voteItem}>
                <span style={styles.voteModel}>Forgery Model</span>
                <span
                  style={{
                    ...styles.voteResult,
                    backgroundColor:
                      result.models.forgery > 0.5 ? "#ffebee" : "#e8f5e9",
                    color: result.models.forgery > 0.5 ? "#c62828" : "#2e7d32",
                  }}
                >
                  {result.models.forgery > 0.5 ? "SUSPICIOUS" : "REAL"}
                </span>
              </div>
            )}

            {result?.models?.comofod !== undefined && (
              <div style={styles.voteItem}>
                <span style={styles.voteModel}>CoMoFoD Model</span>
                <span
                  style={{
                    ...styles.voteResult,
                    backgroundColor:
                      result.models.comofod > 0.5 ? "#ffebee" : "#e8f5e9",
                    color: result.models.comofod > 0.5 ? "#c62828" : "#2e7d32",
                  }}
                >
                  {result.models.comofod > 0.5 ? "SUSPICIOUS" : "REAL"}
                </span>
              </div>
            )}

            {result?.models?.embedding !== undefined && (
              <div style={styles.voteItem}>
                <span style={styles.voteModel}>Embedding Model</span>
                <span
                  style={{
                    ...styles.voteResult,
                    backgroundColor:
                      result.models.embedding > 0.5 ? "#ffebee" : "#e8f5e9",
                    color: result.models.embedding > 0.5 ? "#c62828" : "#2e7d32",
                  }}
                >
                  {result.models.embedding > 0.5 ? "SUSPICIOUS" : "REAL"}
                </span>
              </div>
            )}
          </div>
        )}

        <div style={styles.voteSummary}>
          <p style={styles.voteSummaryText}>
            <strong>Total Votes:</strong> {votes} out of {total} models flagged as suspicious
          </p>
          <p style={styles.finalMessage}>{getVoteInterpretation(votes, total)}</p>
        </div>
      </div>
    );
  };

  // Render anomaly detection section
  const renderAnomalyDetection = () => {
    if (!result || result?.file_type === "pdf") return null;

    return (
      <div style={styles.sectionCard}>
        <h3 style={styles.sectionTitle}>Anomaly Detection</h3>

        {result?.anomalies?.count > 0 ? (
          <div style={styles.anomalyDetails}>
            <div style={styles.anomalyItem}>
              <span style={styles.anomalyLabel}>Anomalous Regions Detected:</span>
              <span style={styles.anomalyValue}>{result.anomalies.count}</span>
            </div>
            <div style={styles.anomalyItem}>
              <span style={styles.anomalyLabel}>Overall Anomaly Score:</span>
              <span style={styles.anomalyValue}>
                {(result.anomalies.overall_score * 100).toFixed(2)}%
              </span>
            </div>
            <div style={styles.anomalyItem}>
              <span style={styles.anomalyLabel}>Regions Flagged:</span>
              <span style={styles.anomalyValue}>{result.anomalies.regions}</span>
            </div>
            <p style={styles.anomalyWarning}>
              {result.anomalies.count} anomalous region{result.anomalies.count !== 1 ? "s" : ""}{" "}
              detected in document
            </p>
          </div>
        ) : (
          <div style={styles.noAnomalyBox}>
            <p style={styles.noAnomalyText}>
              No anomalies detected. Document structure and handwriting appear consistent.
            </p>
          </div>
        )}
      </div>
    );
  };

  // Render OCR section with better styling
  const renderOCRSection = () => {
    if (!result?.ocr_text || result?.file_type === "pdf") return null;

    const textContent = typeof result.ocr_text === "string" ? result.ocr_text : JSON.stringify(result.ocr_text);

    return (
      <div style={styles.sectionCard}>
        <h3 style={styles.sectionTitle}>Extracted Text (OCR)</h3>

        <div style={styles.ocrContainer}>
          <div style={styles.ocrTextBox}>
            {textContent
              .split("\n")
              .map((line, idx) => line.trim() && <div key={idx}>{line}</div>)}
          </div>
        </div>

        <p style={styles.ocrNote}>
          Note: OCR text extraction may contain formatting variations depending on document quality and image resolution.
        </p>
      </div>
    );
  };

  // Render heatmap section
  const renderHeatmapSection = () => {
    if (!result?.heatmap_path || result?.file_type === "pdf") return null;

    return (
      <div style={styles.sectionCard}>
        <h3 style={styles.sectionTitle}>Heatmap Visualization</h3>

        <div style={styles.heatmapContainer}>
          <img
            src={`http://127.0.0.1:8000/${result.heatmap_path}`}
            alt="Anomaly heatmap"
            style={styles.heatmapImage}
            onError={(e) => {
              e.target.style.display = "none";
              e.target.parentElement.innerHTML +=
                '<p style="color: #999; margin: 10px 0;">Heatmap image unavailable</p>';
            }}
            onLoad={() => {
              console.log("Heatmap loaded:", result.heatmap_path);
            }}
          />
        </div>
      </div>
    );
  };

  const statusColor = getStatusColor(result?.status);

  return (
    <div style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <h1 style={styles.title}>MedForge</h1>
        <p style={styles.subtitle}>Advanced Document Authenticity Analysis</p>
      </div>

      {/* Upload Section */}
      <div style={styles.card}>
        <h2 style={styles.cardTitle}>Upload Document</h2>

        <div style={styles.inputContainer}>
          <label style={styles.label}>
            <input
              type="file"
              onChange={handleFileChange}
              accept="image/*,.pdf"
              style={styles.fileInput}
            />
            <span style={styles.inputLabel}>
              {file ? "✓ File selected" : "Choose file (Image or PDF)"}
            </span>
          </label>
        </div>

        {file && (
          <div style={styles.fileName}>
            <strong>Selected file:</strong> {file.name}
          </div>
        )}

        <button
          style={{
            ...styles.button,
            opacity: loading ? 0.6 : 1,
            cursor: loading ? "not-allowed" : "pointer",
          }}
          onClick={handleUpload}
          disabled={loading || !file}
        >
          {loading ? "Analyzing..." : "Analyze Document"}
        </button>

        {error && <div style={styles.error}>{error}</div>}
      </div>

      {/* Results Section */}
      {result && (
        <div style={styles.resultsWrapper}>
          {/* Report Button - Top Right */}
          <div style={styles.reportButtonContainer}>
            <button
              style={styles.reportButton}
              onClick={() => setShowReportModal(true)}
              title="Generate and download analysis report"
            >
              📋 Generate Report
            </button>
          </div>

          <div style={styles.resultCard}>
            <h2 style={styles.resultTitle}>Analysis Results</h2>

            {/* Status, Confidence, Final Score - Enhanced */}
            <div style={styles.statusContainer}>
              <div style={{ ...styles.statusBox, backgroundColor: statusColor.bg }}>
                <p style={styles.statusLabel}>Status</p>
                <p style={{ ...styles.statusValue, color: statusColor.text }}>
                  {result.status}
                </p>
              </div>

              {result.confidence !== undefined && result.confidence !== null && (
                <div style={styles.confidenceBox}>
                  <p style={styles.statusLabel}>Confidence:</p>
                  <p style={styles.statusValue}>{getConfidenceValue(result.confidence)}%</p>
                  <div style={styles.miniProgressBar}>
                    <div
                      style={{
                        ...styles.miniProgressFill,
                        width: `${getConfidenceValue(result.confidence)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {result.final_score !== undefined && (
                <div style={styles.scoreBox}>
                  <p style={styles.statusLabel}>Final Score:</p>
                  <p style={styles.statusValue}>{(result.final_score * 100).toFixed(2)}%</p>
                </div>
              )}
            </div>

            {/* Model/PDF Analysis Breakdown */}
            {result?.file_type === "pdf" ? renderPDFAnalysis() : renderModelBreakdown()}

            {/* Processing Summary */}
            {renderProcessingSummary()}

            {/* Final Decision */}
            {renderFinalDecision()}

            {/* Heatmap Section */}
            {renderHeatmapSection()}

            {/* Action Buttons */}
            <div style={styles.actionButtonsContainer}>
              <button
                style={{
                  ...styles.button,
                  backgroundColor: "#6c757d",
                }}
                onClick={() => {
                  setFile(null);
                  setResult(null);
                  setError(null);
                }}
              >
                Analyze Another Document
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {showReportModal && result && (
        <div style={styles.modalOverlay} onClick={() => setShowReportModal(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>Analysis Report Preview</h2>
              <button
                style={styles.closeButton}
                onClick={() => setShowReportModal(false)}
              >
                ×
              </button>
            </div>

            <div style={styles.modalBody}>
              <div ref={reportRef} style={styles.reportContent}>
                {/* Report Content */}
                <div style={styles.reportSection}>
                  <h1 style={styles.reportTitle}>MedForge Analysis Report</h1>
                  <p style={styles.reportDate}>
                    Generated: {new Date().toLocaleString()}
                  </p>
                </div>

                {/* Report: Status & Confidence */}
                <div style={styles.reportSection}>
                  <h2 style={styles.reportHeading}>Final Decision</h2>
                  <div
                    style={{
                      ...styles.reportStatus,
                      backgroundColor: statusColor.bg,
                      color: statusColor.text,
                    }}
                  >
                    <p style={styles.reportStatusText}>
                      Status: <strong>{result.status}</strong>
                    </p>
                    <p style={styles.reportStatusText}>
                      Confidence: <strong>{getConfidenceValue(result.confidence)}%</strong>
                    </p>
                    <p style={styles.reportStatusText}>
                      Final Score: <strong>{(result.final_score * 100).toFixed(2)}%</strong>
                    </p>
                  </div>
                </div>

                {/* Report: Model Outputs */}
                <div style={styles.reportSection}>
                  <h2 style={styles.reportHeading}>Model Analysis</h2>

                  {result.models?.forgery !== undefined && (
                    <div style={styles.reportModel}>
                      <p style={styles.reportModelName}>Forgery Detection Model</p>
                      <p style={styles.reportModelScore}>
                        Score: {(result.models.forgery * 100).toFixed(2)}%
                      </p>
                      <p style={styles.reportModelInterpretation}>
                        {getModelInterpretation("forgery", result.models.forgery)}
                      </p>
                    </div>
                  )}

                  {result.models?.comofod !== undefined && (
                    <div style={styles.reportModel}>
                      <p style={styles.reportModelName}>CoMoFoD Model (VGG16 + ELA)</p>
                      <p style={styles.reportModelScore}>
                        Score: {(result.models.comofod * 100).toFixed(2)}%
                      </p>
                      <p style={styles.reportModelInterpretation}>
                        {getModelInterpretation("comofod", result.models.comofod)}
                      </p>
                    </div>
                  )}

                  {result.models?.embedding !== undefined && (
                    <div style={styles.reportModel}>
                      <p style={styles.reportModelName}>Handwriting Embedding Model</p>
                      <p style={styles.reportModelScore}>
                        Score: {(result.models.embedding * 100).toFixed(2)}%
                      </p>
                      <p style={styles.reportModelInterpretation}>
                        {getModelInterpretation("embedding", result.models.embedding)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Report: Voting Summary */}
                <div style={styles.reportSection}>
                  <h2 style={styles.reportHeading}>Voting Summary</h2>
                  <p style={styles.reportText}>
                    {getVoteInterpretation(
                      result.verdict_votes,
                      result.verdict_votes_total
                    )}
                  </p>
                </div>

                {/* Report: Anomalies */}
                {result.anomalies && (
                  <div style={styles.reportSection}>
                    <h2 style={styles.reportHeading}>Anomaly Detection</h2>
                    <p style={styles.reportText}>
                      Anomalous regions detected: {result.anomalies.count}
                    </p>
                    <p style={styles.reportText}>
                      Overall anomaly score: {(result.anomalies.overall_score * 100).toFixed(2)}%
                    </p>
                  </div>
                )}

                {/* Report: Footer */}
                <div style={styles.reportFooter}>
                  <p style={styles.reportFooterText}>
                    This report was automatically generated by MedForge document authenticity analysis system.
                  </p>
                </div>
              </div>
            </div>

            <div style={styles.modalFooter}>
              <button
                style={{
                  ...styles.button,
                  backgroundColor: "#6c757d",
                }}
                onClick={() => setShowReportModal(false)}
              >
                Close
              </button>
              <button
                style={{
                  ...styles.button,
                  backgroundColor: "#007bff",
                }}
                onClick={generatePDFReport}
              >
                Download PDF Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    padding: "20px",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    backgroundColor: "#f5f7fa",
  },
  header: {
    textAlign: "center",
    marginBottom: "40px",
    paddingTop: "20px",
  },
  title: {
    fontSize: "42px",
    fontWeight: "800",
    color: "#1a3a52",
    margin: "0 0 8px 0",
    letterSpacing: "-0.5px",
  },
  subtitle: {
    fontSize: "16px",
    color: "#7a8a99",
    margin: "0",
    fontWeight: "500",
  },
  card: {
    background: "#fff",
    padding: "30px",
    borderRadius: "12px",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
    maxWidth: "500px",
    margin: "0 auto 30px",
    border: "1px solid #e1e8ed",
  },
  cardTitle: {
    fontSize: "18px",
    fontWeight: "700",
    color: "#1a3a52",
    marginTop: "0",
    marginBottom: "20px",
  },
  inputContainer: {
    marginBottom: "20px",
  },
  label: {
    display: "block",
    cursor: "pointer",
  },
  fileInput: {
    display: "none",
  },
  inputLabel: {
    display: "block",
    padding: "14px",
    border: "2px solid #e1e8ed",
    borderRadius: "8px",
    textAlign: "center",
    color: "#7a8a99",
    fontSize: "14px",
    fontWeight: "500",
    transition: "all 0.3s ease",
    backgroundColor: "#f9fafb",
  },
  fileName: {
    fontSize: "13px",
    color: "#28a745",
    marginBottom: "15px",
    padding: "12px 14px",
    backgroundColor: "#f0f9f5",
    borderRadius: "6px",
    border: "1px solid #d4e8dd",
  },
  button: {
    width: "100%",
    padding: "12px",
    border: "none",
    backgroundColor: "#007bff",
    color: "white",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.3s ease",
  },
  error: {
    marginTop: "12px",
    padding: "14px",
    backgroundColor: "#fff3cd",
    color: "#856404",
    borderRadius: "8px",
    fontSize: "13px",
    border: "1px solid #ffc107",
  },
  resultsWrapper: {
    position: "relative",
    maxWidth: "900px",
    margin: "0 auto",
  },
  reportButtonContainer: {
    position: "absolute",
    top: "-50px",
    right: "0",
    zIndex: 10,
  },
  reportButton: {
    padding: "10px 20px",
    backgroundColor: "#28a745",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.3s ease",
  },
  resultCard: {
    background: "#fff",
    padding: "40px",
    borderRadius: "12px",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
    border: "1px solid #e1e8ed",
  },
  resultTitle: {
    fontSize: "26px",
    fontWeight: "800",
    color: "#1a3a52",
    marginTop: "0",
    marginBottom: "30px",
    borderBottom: "3px solid #e1e8ed",
    paddingBottom: "16px",
  },
  statusContainer: {
    display: "flex",
    gap: "20px",
    marginBottom: "35px",
    flexWrap: "wrap",
  },
  statusBox: {
    flex: "1",
    minWidth: "160px",
    padding: "20px",
    borderRadius: "10px",
    textAlign: "center",
    border: "1px solid rgba(0, 0, 0, 0.1)",
  },
  confidenceBox: {
    flex: "1",
    minWidth: "160px",
    padding: "20px",
    backgroundColor: "#e7f3ff",
    borderRadius: "10px",
    textAlign: "center",
    border: "1px solid #b3d9f2",
  },
  scoreBox: {
    flex: "1",
    minWidth: "160px",
    padding: "20px",
    backgroundColor: "#f0f4f8",
    borderRadius: "10px",
    textAlign: "center",
    border: "1px solid #d0dce5",
  },
  statusLabel: {
    margin: "0 0 8px 0",
    fontSize: "11px",
    fontWeight: "800",
    color: "#666",
    textTransform: "uppercase",
    letterSpacing: "1px",
  },
  statusValue: {
    margin: "0",
    fontSize: "32px",
    fontWeight: "800",
  },
  miniProgressBar: {
    width: "100%",
    height: "6px",
    backgroundColor: "#e1e8ed",
    borderRadius: "3px",
    overflow: "hidden",
    marginTop: "8px",
  },
  miniProgressFill: {
    height: "100%",
    backgroundColor: "#007bff",
    borderRadius: "3px",
  },
  sectionCard: {
    backgroundColor: "#f9fafb",
    padding: "25px",
    borderRadius: "10px",
    marginBottom: "25px",
    border: "1px solid #e1e8ed",
  },
  sectionTitle: {
    fontSize: "16px",
    fontWeight: "800",
    color: "#1a3a52",
    marginTop: "0",
    marginBottom: "20px",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  modelsContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: "20px",
  },
  modelCard: {
    backgroundColor: "#ffffff",
    padding: "20px",
    borderRadius: "10px",
    border: "1px solid #e1e8ed",
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
  },
  modelHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "12px",
  },
  modelName: {
    margin: "0",
    fontSize: "14px",
    fontWeight: "700",
    color: "#1a3a52",
    flex: 1,
  },
  modelKey: {
    fontSize: "20px",
    marginLeft: "10px",
  },
  modelDescription: {
    fontSize: "12px",
    color: "#7a8a99",
    margin: "0 0 15px 0",
    lineHeight: "1.5",
  },
  scoreDisplay: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "10px",
    paddingBottom: "10px",
    borderBottom: "1px solid #e1e8ed",
  },
  scoreLabel: {
    fontSize: "12px",
    fontWeight: "700",
    color: "#666",
    textTransform: "uppercase",
  },
  scoreValue: {
    fontSize: "16px",
    fontWeight: "800",
    color: "#007bff",
    fontFamily: "monospace",
  },
  progressBarContainer: {
    width: "100%",
    height: "8px",
    backgroundColor: "#e1e8ed",
    borderRadius: "4px",
    overflow: "hidden",
    marginBottom: "12px",
  },
  progressBar: {
    height: "100%",
    transition: "width 0.3s ease",
  },
  interpretationBox: {
    backgroundColor: "#f0f4f8",
    padding: "12px",
    borderRadius: "6px",
    marginTop: "10px",
    border: "1px solid #d0dce5",
  },
  interpretationText: {
    margin: "0",
    fontSize: "13px",
    color: "#333",
    lineHeight: "1.5",
    fontWeight: "500",
  },
  naBox: {
    backgroundColor: "#fff3cd",
    padding: "12px",
    borderRadius: "6px",
    border: "1px solid #ffc107",
  },
  naText: {
    margin: "0",
    fontSize: "13px",
    color: "#856404",
    fontWeight: "500",
  },
  stepsContainer: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
  stepItem: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px 14px",
    backgroundColor: "#ffffff",
    borderRadius: "8px",
    border: "1px solid #e1e8ed",
  },
  stepIcon: {
    fontSize: "18px",
    minWidth: "24px",
  },
  stepText: {
    flex: 1,
    fontSize: "13px",
    color: "#333",
    fontWeight: "500",
  },
  checkmark: {
    fontSize: "16px",
    color: "#28a745",
    fontWeight: "700",
  },
  votingContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "15px",
    marginBottom: "20px",
  },
  voteItem: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "15px",
    backgroundColor: "#ffffff",
    borderRadius: "8px",
    border: "1px solid #e1e8ed",
  },
  voteModel: {
    fontSize: "12px",
    fontWeight: "700",
    color: "#7a8a99",
    textTransform: "uppercase",
  },
  voteResult: {
    fontSize: "14px",
    fontWeight: "700",
    padding: "8px 12px",
    borderRadius: "6px",
    textAlign: "center",
  },
  voteSummary: {
    backgroundColor: "#ffffff",
    padding: "15px",
    borderRadius: "8px",
    border: "1px solid #e1e8ed",
  },
  voteSummaryText: {
    margin: "0 0 10px 0",
    fontSize: "13px",
    color: "#666",
    fontWeight: "500",
  },
  finalMessage: {
    margin: "0",
    fontSize: "14px",
    color: "#1a3a52",
    fontWeight: "600",
    lineHeight: "1.6",
  },
  anomalyDetails: {
    backgroundColor: "#ffffff",
    padding: "15px",
    borderRadius: "8px",
    border: "1px solid #ffc107",
  },
  anomalyItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 0",
    fontSize: "13px",
    borderBottom: "1px solid #e1e8ed",
  },
  anomalyLabel: {
    fontWeight: "700",
    color: "#666",
  },
  anomalyValue: {
    fontWeight: "700",
    color: "#dc3545",
    fontFamily: "monospace",
  },
  anomalyWarning: {
    margin: "12px 0 0 0",
    fontSize: "13px",
    color: "#856404",
    backgroundColor: "#fff3cd",
    padding: "10px 12px",
    borderRadius: "6px",
    border: "1px solid #ffc107",
  },
  noAnomalyBox: {
    backgroundColor: "#e8f5e9",
    padding: "15px",
    borderRadius: "8px",
    border: "1px solid #4caf50",
  },
  noAnomalyText: {
    margin: "0",
    fontSize: "14px",
    color: "#2e7d32",
    fontWeight: "600",
  },
  ocrContainer: {
    backgroundColor: "#ffffff",
    borderRadius: "8px",
    border: "1px solid #e1e8ed",
    overflow: "hidden",
  },
  ocrTextBox: {
    backgroundColor: "#f9fafb",
    padding: "15px",
    fontSize: "12px",
    lineHeight: "1.8",
    color: "#333",
    maxHeight: "250px",
    overflowY: "auto",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    fontFamily: "monospace",
  },
  ocrNote: {
    fontSize: "12px",
    color: "#999",
    marginTop: "10px",
    fontStyle: "italic",
    margin: "12px 0 0 0",
  },
  heatmapContainer: {
    backgroundColor: "#ffffff",
    padding: "15px",
    borderRadius: "8px",
    border: "1px solid #e1e8ed",
    textAlign: "center",
  },
  heatmapImage: {
    maxWidth: "100%",
    borderRadius: "6px",
    maxHeight: "400px",
    boxShadow: "0 2px 6px rgba(0, 0, 0, 0.1)",
  },
  actionButtonsContainer: {
    display: "flex",
    gap: "15px",
    marginTop: "30px",
    paddingTop: "25px",
    borderTop: "2px solid #e1e8ed",
  },

  // Modal Styles
  modalOverlay: {
    position: "fixed",
    top: "0",
    left: "0",
    right: "0",
    bottom: "0",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
    padding: "20px",
  },
  modalContent: {
    background: "#fff",
    borderRadius: "12px",
    boxShadow: "0 8px 32px rgba(0, 0, 0, 0.2)",
    maxWidth: "800px",
    width: "100%",
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "20px 25px",
    borderBottom: "1px solid #e1e8ed",
    flexShrink: 0,
  },
  modalTitle: {
    margin: "0",
    fontSize: "18px",
    fontWeight: "700",
    color: "#1a3a52",
  },
  closeButton: {
    background: "none",
    border: "none",
    fontSize: "24px",
    cursor: "pointer",
    color: "#999",
    padding: "0",
    width: "32px",
    height: "32px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: {
    flex: "1",
    overflowY: "auto",
    padding: "20px",
  },
  reportContent: {
    backgroundColor: "#ffffff",
    padding: "30px",
    fontSize: "13px",
    color: "#333",
    lineHeight: "1.8",
  },
  reportSection: {
    marginBottom: "25px",
    paddingBottom: "20px",
    borderBottom: "1px solid #e1e8ed",
  },
  reportTitle: {
    margin: "0 0 10px 0",
    fontSize: "28px",
    fontWeight: "800",
    color: "#1a3a52",
  },
  reportDate: {
    margin: "0",
    fontSize: "12px",
    color: "#999",
  },
  reportHeading: {
    margin: "0 0 15px 0",
    fontSize: "16px",
    fontWeight: "700",
    color: "#1a3a52",
  },
  reportStatus: {
    padding: "15px",
    borderRadius: "8px",
    marginBottom: "10px",
  },
  reportStatusText: {
    margin: "5px 0",
    fontSize: "13px",
    fontWeight: "500",
  },
  reportModel: {
    backgroundColor: "#f9fafb",
    padding: "15px",
    borderRadius: "8px",
    marginBottom: "12px",
    border: "1px solid #e1e8ed",
  },
  reportModelName: {
    margin: "0 0 5px 0",
    fontSize: "13px",
    fontWeight: "700",
    color: "#1a3a52",
  },
  reportModelScore: {
    margin: "0 0 5px 0",
    fontSize: "12px",
    color: "#007bff",
    fontWeight: "600",
    fontFamily: "monospace",
  },
  reportModelInterpretation: {
    margin: "0",
    fontSize: "12px",
    color: "#666",
    lineHeight: "1.5",
  },
  reportText: {
    margin: "8px 0",
    fontSize: "13px",
    color: "#666",
  },
  reportOCRBox: {
    backgroundColor: "#f9fafb",
    padding: "12px",
    borderRadius: "8px",
    border: "1px solid #e1e8ed",
    maxHeight: "200px",
    overflowY: "auto",
  },
  reportOCRText: {
    margin: "4px 0",
    fontSize: "12px",
    color: "#333",
  },
  reportFooter: {
    marginTop: "20px",
    paddingTop: "15px",
    borderTop: "1px solid #e1e8ed",
    textAlign: "center",
  },
  reportFooterText: {
    margin: "0",
    fontSize: "11px",
    color: "#999",
    fontStyle: "italic",
  },
  modalFooter: {
    display: "flex",
    gap: "12px",
    padding: "15px 25px",
    borderTop: "1px solid #e1e8ed",
    flexShrink: 0,
    justifyContent: "flex-end",
  },
};

export default App;
