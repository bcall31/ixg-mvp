-- Biomarker descriptions aligned with iXG example report copy (APX, TAI, WLR introductory sections).
-- Run after markers exist; updates are no-ops if names differ from your seed data.

UPDATE markers SET description = 'IL-6 is produced by working muscle and often increases temporarily after training. Short-term elevation may support normal recovery, while consistently higher IL-6 levels may be associated with ongoing inflammatory activity or reduced recovery between sessions.'
WHERE name IN ('IL-6', 'IL6');

UPDATE markers SET description = 'TNF-α commonly rises during periods of acute physical stress. Elevation outside of these short windows may be indicative of increased inflammatory load or higher physiological stress.'
WHERE name IN ('TNF-α', 'TNFA', 'TNF-a');

UPDATE markers SET description = 'IL-1β plays a role in early tissue-repair signaling. Persistently elevated levels may suggest the possibility of accumulated micro-stress or insufficient recovery.'
WHERE name IN ('IL-1β', 'IL1B', 'IL1β');

UPDATE markers SET description = 'IL-10 generally helps moderate inflammatory responses. Reduced IL-10 levels during recovery periods may be associated with slower resolution of inflammatory activity.'
WHERE name IN ('IL-10', 'IL10');

UPDATE markers SET description = 'IL-18 is often linked with cellular and mitochondrial stress. Higher levels outside of intense training blocks may be consistent with increased stress load.'
WHERE name IN ('IL-18', 'IL18');

UPDATE markers SET description = 'CRP reflects overall inflammatory activity. Temporary increases may occur with normal recovery, but sustained elevation can be consistent with continuing systemic stress.'
WHERE name IN ('CRP');

UPDATE markers SET description = 'IL-8 helps recruit immune cells to areas under physical strain. Prolonged elevation may be associated with ongoing tissue stress or delayed recovery.'
WHERE name IN ('IL-8', 'IL8');

UPDATE markers SET description = 'CD163 is expressed on macrophages involved in cleanup and tissue support. Lower values during rest periods may suggest incomplete resolution of inflammatory processes.'
WHERE name IN ('CD163');

UPDATE markers SET description = 'TLR4 responds to stress signals from tissues or the gut. Elevated levels may reflect increased immune alertness or exposure to physiological stressors.'
WHERE name IN ('TLR4');

UPDATE markers SET description = 'LDH-A supports anaerobic energy production. Higher levels may reflect a greater reliance on rapid, less efficient energy pathways or increased metabolic strain.'
WHERE name IN ('LDH-A', 'LDHA');

UPDATE markers SET description = 'LDH-B is involved in recycling lactate for aerobic energy production. Higher LDH-B relative to LDH-A may be consistent with more efficient mitochondrial energy turnover.'
WHERE name IN ('LDH-B', 'LDHB');

UPDATE markers SET description = 'HMOX1 is an antioxidant enzyme activated during oxidative stress. Increased expression may suggest activation of protective pathways, while lower levels may indicate limited antioxidant response relative to stress.'
WHERE name IN ('HMOX1');

UPDATE markers SET description = 'TGF-β1 is involved in collagen formation and tissue remodeling. Higher-than-expected levels may be associated with increased stiffness or over-repair, while balanced levels may support normal structural adaptation.'
WHERE name IN ('TGF-β1', 'TGFB1');

UPDATE markers SET description = 'COL1A1 contributes to collagen production in tendons and ligaments. Elevated levels may reflect active connective-tissue reinforcement, while lower levels during training periods may suggest slower structural adaptation.'
WHERE name IN ('COL1A1');

UPDATE markers SET description = 'MMP9 helps break down tissue so remodeling can occur. Sustained elevation without adequate counterbalance may be indicative of increased tissue turnover or higher soft-tissue strain.'
WHERE name IN ('MMP9');

UPDATE markers SET description = 'TIMP1 moderates MMP9 activity. Higher TIMP1 levels during recovery periods may be supportive of tissue repair, whereas lower values may suggest incomplete stabilization of connective tissues.'
WHERE name IN ('TIMP1');

UPDATE markers SET description = 'NLRP3 is a sensor associated with cellular stress signaling. Elevation outside heavy-training periods may reflect increased physiological load or early signs of systemic fatigue.'
WHERE name IN ('NLRP3');

UPDATE markers SET description = 'COX-2 supports both inflammation and muscle-adaptation signaling. Short-term increases may aid normal recovery, while sustained elevation may be associated with ongoing inflammatory activity.'
WHERE name IN ('COX-2', 'COX2');

UPDATE markers SET description = 'NOS-2 produces nitric oxide during oxidative stress. Moderate levels may support signaling and blood flow, whereas higher levels can be consistent with oxidative burden.'
WHERE name IN ('NOS-2', 'NOS2');

UPDATE markers SET description = 'MCP1 (Monocyte Chemoattractant Protein-1): A molecule that recruits certain immune cells. High levels may indicate continued immune cell movement into tissues.'
WHERE name IN ('MCP1', 'MCP-1');

UPDATE markers SET description = 'IL17 (Interleukin-17): A marker of a specific type of immune response involved in inflammation. Elevated levels may reflect immune imbalance or prolonged inflammatory activity.'
WHERE name IN ('IL17', 'IL-17');

UPDATE markers SET description = 'IFNG (Interferon-γ): An immune signal that helps the body fight infections. When it remains high, it may suggest ongoing immune activation and increased communication between the immune system and the nervous system.'
WHERE name IN ('IFNG', 'IFN-γ', 'IFNG');

UPDATE markers SET description = 'CASP1 (Caspase-1): An enzyme that activates certain inflammatory signals. High levels may reflect engagement of the body’s inflammasome system.'
WHERE name IN ('CASP1');

UPDATE markers SET description = 'CYCS (Cytochrome c): A protein released when mitochondria are under stress. Elevated levels may indicate oxidative or metabolic strain.'
WHERE name IN ('CYCS');

UPDATE markers SET description = 'IL-1Ra (Interleukin 1 receptor antagonist): It reduces during weight loss as a result of resolving inflammatory burden. It is elevated in obesity and insulin resistance.'
WHERE name IN ('IL-1Ra', 'IL1Ra');

UPDATE markers SET description = 'Ratio of LDHA to LDHB reflecting balance between glycolytic and oxidative metabolism; used with panel-specific reference ranges.'
WHERE name = 'LDHA : LDHB Ratio';
