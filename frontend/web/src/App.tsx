import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface TalentData {
  id: string;
  name: string;
  encryptedValue: number;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified?: boolean;
  decryptedValue?: number;
  trustLevel: number;
  skillLevel: number;
}

interface ChartData {
  label: string;
  value: number;
  color: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [talents, setTalents] = useState<TalentData[]>([]);
  const [filteredTalents, setFilteredTalents] = useState<TalentData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingData, setCreatingData] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newTalentData, setNewTalentData] = useState({ 
    name: "", 
    encryptedValue: "", 
    publicValue1: "", 
    publicValue2: "", 
    description: "" 
  });
  const [selectedTalent, setSelectedTalent] = useState<TalentData | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("trustLevel");
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [stats, setStats] = useState({
    totalTalents: 0,
    verifiedTalents: 0,
    averageTrust: 0,
    totalEncrypted: 0
  });

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevm = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('FHEVM initialization failed:', error);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevm();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const contract = await getContractReadOnly();
        if (contract) {
          setContractAddress(await contract.getAddress());
          await fetchTalents(contract);
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isConnected]);

  useEffect(() => {
    filterAndSortTalents();
  }, [talents, searchQuery, sortBy]);

  useEffect(() => {
    updateStats();
    updateChartData();
  }, [talents]);

  const fetchTalents = async (contract: any) => {
    setIsRefreshing(true);
    try {
      const businessIds = await contract.getAllBusinessIds();
      const talentsList: TalentData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const data = await contract.getBusinessData(businessId);
          const trustLevel = calculateTrustLevel(Number(data.publicValue1), Number(data.publicValue2));
          const skillLevel = calculateSkillLevel(Number(data.publicValue1));
          
          talentsList.push({
            id: businessId,
            name: data.name,
            encryptedValue: 0,
            publicValue1: Number(data.publicValue1),
            publicValue2: Number(data.publicValue2),
            description: data.description,
            creator: data.creator,
            timestamp: Number(data.timestamp),
            isVerified: data.isVerified,
            decryptedValue: Number(data.decryptedValue) || 0,
            trustLevel,
            skillLevel
          });
        } catch (e) {
          console.error('Error loading talent data:', e);
        }
      }
      
      setTalents(talentsList);
    } catch (e) {
      console.error('Failed to load talents:', e);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const calculateTrustLevel = (value1: number, value2: number): number => {
    return Math.min(100, Math.round((value1 * 0.6 + value2 * 0.4) * 2));
  };

  const calculateSkillLevel = (value1: number): number => {
    return Math.min(10, Math.round(value1 / 10));
  };

  const filterAndSortTalents = () => {
    let filtered = talents;
    
    if (searchQuery) {
      filtered = filtered.filter(talent => 
        talent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        talent.description.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    
    filtered = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "trustLevel": return b.trustLevel - a.trustLevel;
        case "skillLevel": return b.skillLevel - a.skillLevel;
        case "timestamp": return b.timestamp - a.timestamp;
        default: return 0;
      }
    });
    
    setFilteredTalents(filtered);
  };

  const updateStats = () => {
    const total = talents.length;
    const verified = talents.filter(t => t.isVerified).length;
    const avgTrust = total > 0 ? talents.reduce((sum, t) => sum + t.trustLevel, 0) / total : 0;
    const totalEncrypted = talents.filter(t => !t.isVerified).length;
    
    setStats({
      totalTalents: total,
      verifiedTalents: verified,
      averageTrust: avgTrust,
      totalEncrypted: totalEncrypted
    });
  };

  const updateChartData = () => {
    const trustDistribution = [0, 0, 0, 0, 0];
    talents.forEach(talent => {
      if (talent.trustLevel >= 80) trustDistribution[0]++;
      else if (talent.trustLevel >= 60) trustDistribution[1]++;
      else if (talent.trustLevel >= 40) trustDistribution[2]++;
      else if (talent.trustLevel >= 20) trustDistribution[3]++;
      else trustDistribution[4]++;
    });

    setChartData([
      { label: "Elite 80-100", value: trustDistribution[0], color: "#3a86ff" },
      { label: "Senior 60-79", value: trustDistribution[1], color: "#4361ee" },
      { label: "Mid 40-59", value: trustDistribution[2], color: "#4cc9f0" },
      { label: "Junior 20-39", value: trustDistribution[3], color: "#4895ef" },
      { label: "Entry 0-19", value: trustDistribution[4], color: "#560bad" }
    ]);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create talent verification" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing, please wait" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createTalentData = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingData(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating talent verification with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract available");
      
      const encryptedValue = parseInt(newTalentData.encryptedValue) || 0;
      const businessId = `talent-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      const encryptedResult = await encrypt(contractAddress, address, encryptedValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newTalentData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newTalentData.publicValue1) || 0,
        parseInt(newTalentData.publicValue2) || 0,
        newTalentData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Talent verification created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      const freshContract = await getContractReadOnly();
      if (freshContract) {
        await fetchTalents(freshContract);
      }
      
      setShowCreateModal(false);
      setNewTalentData({ 
        name: "", 
        encryptedValue: "", 
        publicValue1: "", 
        publicValue2: "", 
        description: "" 
      });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingData(false); 
    }
  };

  const handleDecryptClick = async (talentId: string) => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet to decrypt" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    await decryptData(talentId);
  };

  const decryptData = async (talentId: string): Promise<number | null> => {
    if (!isConnected || !address) return null;
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const talentData = await contractRead.getBusinessData(talentId);
      if (talentData.isVerified) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        const freshContract = await getContractReadOnly();
        if (freshContract) {
          await fetchTalents(freshContract);
        }
        
        return Number(talentData.decryptedValue) || 0;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(talentId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(talentId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      await fetchTalents(contractRead);
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted and verified!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(result.decryptionResult.clearValues[encryptedValueHandle]);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data is already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        const freshContract = await getContractReadOnly();
        if (freshContract) {
          await fetchTalents(freshContract);
        }
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleIsAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (contract) {
        const available = await contract.isAvailable();
        if (available) {
          setTransactionStatus({ 
            visible: true, 
            status: "success", 
            message: "Contract is available" 
          });
          setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
        }
      }
    } catch (error) {
      console.error('Error checking availability:', error);
    }
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="spinner"></div>
      <p>Loading Silent Talent Verification...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo-section">
          <h1>Silent Talent Elite</h1>
          <p className="subtitle">FHE-Powered Talent Verification</p>
        </div>
        
        <div className="header-actions">
          <div className="search-box">
            <input
              type="text"
              placeholder="Search talents..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
            <select 
              value={sortBy} 
              onChange={(e) => setSortBy(e.target.value)}
              className="sort-select"
            >
              <option value="trustLevel">Trust Level</option>
              <option value="skillLevel">Skill Level</option>
              <option value="timestamp">Recent</option>
            </select>
          </div>
          
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
          >
            + New Verification
          </button>
          
          <button 
            onClick={handleIsAvailable} 
            className="check-btn"
          >
            Check Contract
          </button>
          
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content">
        <div className="stats-section">
          <div className="stat-card">
            <div className="stat-icon">👥</div>
            <div className="stat-content">
              <h3>Total Talents</h3>
              <p className="stat-number">{stats.totalTalents}</p>
            </div>
          </div>
          
          <div className="stat-card">
            <div className="stat-icon">✅</div>
            <div className="stat-content">
              <h3>Verified Data</h3>
              <p className="stat-number">{stats.verifiedTalents}</p>
            </div>
          </div>
          
          <div className="stat-card">
            <div className="stat-icon">📊</div>
            <div className="stat-content">
              <h3>Avg Trust Level</h3>
              <p className="stat-number">{stats.averageTrust.toFixed(1)}</p>
            </div>
          </div>
          
          <div className="stat-card">
            <div className="stat-icon">🔐</div>
            <div className="stat-content">
              <h3>FHE Encrypted</h3>
              <p className="stat-number">{stats.totalEncrypted}</p>
            </div>
          </div>
        </div>
        
        <div className="content-grid">
          <div className="chart-section">
            <h2>Trust Distribution</h2>
            <div className="chart-container">
              {chartData.map((item, index) => (
                <div key={index} className="chart-item">
                  <div className="chart-bar-wrapper">
                    <div 
                      className="chart-bar" 
                      style={{ 
                        height: `${Math.max(20, item.value * 10)}px`,
                        backgroundColor: item.color
                      }}
                    >
                      <span className="bar-value">{item.value}</span>
                    </div>
                  </div>
                  <div className="chart-label">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
          
          <div className="leaderboard-section">
            <h2>Elite Leaderboard</h2>
            <div className="leaderboard-list">
              {filteredTalents.slice(0, 5).map((talent, index) => (
                <div key={talent.id} className="leaderboard-item">
                  <div className="rank">{index + 1}</div>
                  <div className="talent-info">
                    <h4>{talent.name}</h4>
                    <p>Trust: {talent.trustLevel}</p>
                  </div>
                  <div className={`trust-badge level-${Math.floor(talent.trustLevel / 20)}`}>
                    {talent.trustLevel}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        
        <div className="talents-section">
          <div className="section-header">
            <h2>Talent Verifications</h2>
            <button 
              onClick={() => {
                const contract = getContractReadOnly();
                if (contract) fetchTalents(contract);
              }}
              className="refresh-btn"
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          
          <div className="talents-grid">
            {filteredTalents.length === 0 ? (
              <div className="empty-state">
                <p>No talent verifications found</p>
                {!isConnected && (
                  <p className="connect-prompt">Connect wallet to create the first verification</p>
                )}
              </div>
            ) : (
              filteredTalents.map((talent) => (
                <div 
                  key={talent.id} 
                  className={`talent-card ${selectedTalent?.id === talent.id ? "selected" : ""}`}
                  onClick={() => setSelectedTalent(talent)}
                >
                  <div className="card-header">
                    <h3>{talent.name}</h3>
                    <div className={`status-badge ${talent.isVerified ? "verified" : "encrypted"}`}>
                      {talent.isVerified ? "✅ Verified" : "🔐 Encrypted"}
                    </div>
                  </div>
                  
                  <div className="card-content">
                    <p className="description">{talent.description}</p>
                    
                    <div className="stats-row">
                      <div className="stat">
                        <span>Trust Level</span>
                        <div className={`trust-level level-${Math.floor(talent.trustLevel / 20)}`}>
                          {talent.trustLevel}
                        </div>
                      </div>
                      
                      <div className="stat">
                        <span>Skill Level</span>
                        <div className="skill-level">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <div 
                              key={i} 
                              className={`skill-dot ${i < talent.skillLevel ? "active" : ""}`}
                            />
                          ))}
                        </div>
                      </div>
                      
                      <div className="stat">
                        <span>Code Volume</span>
                        <div className="code-volume">{talent.publicValue1}</div>
                      </div>
                    </div>
                    
                    <div className="card-footer">
                      <div className="creator">
                        {talent.creator.substring(0, 6)}...{talent.creator.substring(38)}
                      </div>
                      
                      {!talent.isVerified && isConnected && isInitialized && (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDecryptClick(talent.id);
                          }}
                          className="decrypt-btn"
                          disabled={isDecrypting}
                        >
                          {isDecrypting ? "Decrypting..." : "Verify"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Create Talent Verification</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-btn">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Protection</strong>
                <p>Talent metrics encrypted with Zama FHE (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Talent Name *</label>
                <input 
                  type="text" 
                  value={newTalentData.name} 
                  onChange={(e) => setNewTalentData({...newTalentData, name: e.target.value})}
                  placeholder="Enter talent name..."
                />
              </div>
              
              <div className="form-group">
                <label>FHE Encrypted Revenue (Integer) *</label>
                <input 
                  type="number" 
                  value={newTalentData.encryptedValue} 
                  onChange={(e) => setNewTalentData({...newTalentData, encryptedValue: e.target.value})}
                  placeholder="Enter encrypted revenue..."
                  min="0"
                  step="1"
                />
                <div className="input-hint">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Public Code Volume *</label>
                <input 
                  type="number" 
                  value={newTalentData.publicValue1} 
                  onChange={(e) => setNewTalentData({...newTalentData, publicValue1: e.target.value})}
                  placeholder="Enter code volume..."
                  min="0"
                />
                <div className="input-hint">Public Data</div>
              </div>
              
              <div className="form-group">
                <label>Public Project Count *</label>
                <input 
                  type="number" 
                  value={newTalentData.publicValue2} 
                  onChange={(e) => setNewTalentData({...newTalentData, publicValue2: e.target.value})}
                  placeholder="Enter project count..."
                  min="0"
                />
                <div className="input-hint">Public Data</div>
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <textarea 
                  value={newTalentData.description} 
                  onChange={(e) => setNewTalentData({...newTalentData, description: e.target.value})}
                  placeholder="Enter description..."
                  rows={3}
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createTalentData} 
                disabled={creatingData || isEncrypting || !newTalentData.name || !newTalentData.encryptedValue}
                className="submit-btn"
              >
                {creatingData || isEncrypting ? "Encrypting..." : "Create Verification"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedTalent && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Talent Details</h2>
              <button onClick={() => setSelectedTalent(null)} className="close-btn">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="talent-header">
                <h3>{selectedTalent.name}</h3>
                <div className={`status-badge large ${selectedTalent.isVerified ? "verified" : "encrypted"}`}>
                  {selectedTalent.isVerified ? "✅ On-chain Verified" : "🔐 FHE Encrypted"}
                </div>
              </div>
              
              <p className="description">{selectedTalent.description}</p>
              
              <div className="details-grid">
                <div className="detail-item">
                  <span>Creator</span>
                  <strong>{selectedTalent.creator.substring(0, 6)}...{selectedTalent.creator.substring(38)}</strong>
                </div>
                
                <div className="detail-item">
                  <span>Created</span>
                  <strong>{new Date(selectedTalent.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                
                <div className="detail-item">
                  <span>Trust Level</span>
                  <div className={`trust-level large level-${Math.floor(selectedTalent.trustLevel / 20)}`}>
                    {selectedTalent.trustLevel}
                  </div>
                </div>
                
                <div className="detail-item">
                  <span>Skill Level</span>
                  <div className="skill-level large">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div 
                        key={i} 
                        className={`skill-bar ${i < selectedTalent.skillLevel ? "active" : ""}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
              
              <div className="data-section">
                <h4>Verification Data</h4>
                
                <div className="data-row">
                  <div className="data-label">FHE Encrypted Revenue:</div>
                  <div className="data-value">
                    {selectedTalent.isVerified && selectedTalent.decryptedValue ? 
                      `${selectedTalent.decryptedValue} (Verified)` : 
                      "🔐 Encrypted Integer"
                    }
                  </div>
                  {!selectedTalent.isVerified && isConnected && isInitialized && (
                    <button 
                      onClick={() => handleDecryptClick(selectedTalent.id)}
                      disabled={isDecrypting}
                      className="decrypt-btn"
                    >
                      {isDecrypting ? "Decrypting..." : "Verify Decryption"}
                    </button>
                  )}
                </div>
                
                <div className="data-row">
                  <div className="data-label">Public Code Volume:</div>
                  <div className="data-value">{selectedTalent.publicValue1}</div>
                </div>
                
                <div className="data-row">
                  <div className="data-label">Public Project Count:</div>
                  <div className="data-value">{selectedTalent.publicValue2}</div>
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedTalent(null)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="notification">
          <div className={`notification-content ${transactionStatus.status}`}>
            <div className="notification-icon">
              {transactionStatus.status === "pending" && "⏳"}
              {transactionStatus.status === "success" && "✅"}
              {transactionStatus.status === "error" && "❌"}
            </div>
            <div className="notification-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-section">
            <h4>Silent Talent Elite</h4>
            <p>FHE-Powered Talent Verification System</p>
          </div>
          <div className="footer-section">
            <h4>Features</h4>
            <p>• Cross-protocol Aggregation</p>
            <p>• Trust Grading</p>
            <p>• Privacy Achievement NFT</p>
            <p>• Anonymous Job Messenger</p>
          </div>
          <div className="footer-section">
            <h4>Technology</h4>
            <p>• Zama FHE Integration</p>
            <p>• On-chain Verification</p>
            <p>• Encrypted Talent Metrics</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;