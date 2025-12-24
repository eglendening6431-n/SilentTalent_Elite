pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract SilentTalent_Elite is ZamaEthereumConfig {
    
    struct TalentProfile {
        string talentId;                
        euint32 encryptedAchievement;   
        uint256 publicContribution;     
        uint256 publicExperience;       
        string talentDescription;      
        address creator;               
        uint256 timestamp;             
        uint32 decryptedAchievement;   
        bool isVerified;               
    }
    
    mapping(string => TalentProfile) public talentProfiles;
    
    string[] public talentIds;
    
    event TalentProfileCreated(string indexed talentId, address indexed creator);
    event DecryptionVerified(string indexed talentId, uint32 decryptedAchievement);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createTalentProfile(
        string calldata talentId,
        string calldata name,
        externalEuint32 encryptedAchievement,
        bytes calldata inputProof,
        uint256 publicContribution,
        uint256 publicExperience,
        string calldata talentDescription
    ) external {
        require(bytes(talentProfiles[talentId].talentId).length == 0, "Talent profile already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedAchievement, inputProof)), "Invalid encrypted input");
        
        talentProfiles[talentId] = TalentProfile({
            talentId: name,
            encryptedAchievement: FHE.fromExternal(encryptedAchievement, inputProof),
            publicContribution: publicContribution,
            publicExperience: publicExperience,
            talentDescription: talentDescription,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedAchievement: 0,
            isVerified: false
        });
        
        FHE.allowThis(talentProfiles[talentId].encryptedAchievement);
        
        FHE.makePubliclyDecryptable(talentProfiles[talentId].encryptedAchievement);
        
        talentIds.push(talentId);
        
        emit TalentProfileCreated(talentId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata talentId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(talentProfiles[talentId].talentId).length > 0, "Talent profile does not exist");
        require(!talentProfiles[talentId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(talentProfiles[talentId].encryptedAchievement);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        talentProfiles[talentId].decryptedAchievement = decodedValue;
        talentProfiles[talentId].isVerified = true;
        
        emit DecryptionVerified(talentId, decodedValue);
    }
    
    function getEncryptedAchievement(string calldata talentId) external view returns (euint32) {
        require(bytes(talentProfiles[talentId].talentId).length > 0, "Talent profile does not exist");
        return talentProfiles[talentId].encryptedAchievement;
    }
    
    function getTalentProfile(string calldata talentId) external view returns (
        string memory name,
        uint256 publicContribution,
        uint256 publicExperience,
        string memory talentDescription,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedAchievement
    ) {
        require(bytes(talentProfiles[talentId].talentId).length > 0, "Talent profile does not exist");
        TalentProfile storage profile = talentProfiles[talentId];
        
        return (
            profile.talentId,
            profile.publicContribution,
            profile.publicExperience,
            profile.talentDescription,
            profile.creator,
            profile.timestamp,
            profile.isVerified,
            profile.decryptedAchievement
        );
    }
    
    function getAllTalentIds() external view returns (string[] memory) {
        return talentIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}