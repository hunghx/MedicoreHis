export interface Icd10Item {
  code: string;
  name: string;
}

export interface MedicineItem {
  id: string;
  code: string;
  name: string;
  activeIngredient: string;
  unit: string;
  stock: number;
  defaultUsage: string;
}

export const ICD10_CATALOG: Icd10Item[] = [
  // Hô hấp
  { code: 'J00', name: 'Viêm mũi họng cấp (cảm lạnh thông thường)' },
  { code: 'J01.9', name: 'Viêm xoang cấp, không xác định' },
  { code: 'J02.9', name: 'Viêm họng cấp, không xác định' },
  { code: 'J03.9', name: 'Viêm amidan cấp, không xác định' },
  { code: 'J06.9', name: 'Nhiễm khuẩn đường hô hấp trên cấp' },
  { code: 'J20.9', name: 'Viêm phế quản cấp, không xác định' },
  { code: 'J30.4', name: 'Viêm mũi dị ứng, không xác định' },
  { code: 'J45.9', name: 'Hen phế quản, không xác định' },
  // Tim mạch
  { code: 'I10', name: 'Tăng huyết áp vô căn (nguyên phát)' },
  { code: 'I20.9', name: 'Cơn đau thắt ngực, không xác định' },
  { code: 'I49.9', name: 'Rối loạn nhịp tim, không xác định' },
  { code: 'E78.5', name: 'Tăng lipid máu, không xác định' },
  // Tiêu hóa
  { code: 'K21.9', name: 'Trào ngược dạ dày - thực quản không có viêm' },
  { code: 'K29.7', name: 'Viêm dạ dày, không xác định' },
  { code: 'K30', name: 'Khó tiêu chức năng' },
  { code: 'A09', name: 'Tiêu chảy và viêm dạ dày ruột nhiễm khuẩn' },
  { code: 'K59.0', name: 'Táo bón' },
  // Nội tiết & chuyển hóa
  { code: 'E11', name: 'Đái tháo đường typ 2' },
  { code: 'E03.9', name: 'Suy giáp, không xác định' },
  { code: 'M10.9', name: 'Bệnh gút (Gout), không xác định' },
  // Cơ xương khớp
  { code: 'M54.2', name: 'Đau vùng cổ' },
  { code: 'M54.5', name: 'Đau thắt lưng' },
  { code: 'M17.9', name: 'Thoái hóa khớp gối' },
  { code: 'M79.1', name: 'Đau cơ' },
  // Thần kinh & toàn thân
  { code: 'G43.9', name: 'Đau nửa đầu (Migraine)' },
  { code: 'G47.0', name: 'Rối loạn giấc ngủ (mất ngủ)' },
  { code: 'R51', name: 'Đau đầu' },
  { code: 'R42', name: 'Chóng mặt và hoa mắt' },
  { code: 'R05', name: 'Ho' },
  { code: 'R50.9', name: 'Sốt, không xác định' },
  // Tai mũi họng - Mắt - Da liễu - Tiết niệu - Tổng quát
  { code: 'H66.9', name: 'Viêm tai giữa, không xác định' },
  { code: 'H10.9', name: 'Viêm kết mạc, không xác định' },
  { code: 'L20.9', name: 'Viêm da cơ địa' },
  { code: 'L50.9', name: 'Mề đay, không xác định' },
  { code: 'N39.0', name: 'Nhiễm khuẩn đường tiết niệu' },
  { code: 'Z00.0', name: 'Khám sức khỏe tổng quát' },
];

export const MEDICINE_CATALOG: MedicineItem[] = [
  // Hạ sốt - Giảm đau - Kháng viêm
  { id: 'med-1', code: 'MED-001', name: 'Paracetamol 500mg', activeIngredient: 'Paracetamol', unit: 'viên', stock: 500, defaultUsage: 'Sáng 1, Trưa 1, Tối 1 sau ăn (khi sốt > 38.5°C)' },
  { id: 'med-5', code: 'MED-005', name: 'Efferalgan 500mg (sủi)', activeIngredient: 'Paracetamol', unit: 'viên', stock: 120, defaultUsage: 'Hòa tan 1 viên trong nước khi sốt/đau' },
  { id: 'med-7', code: 'MED-007', name: 'Ibuprofen 400mg', activeIngredient: 'Ibuprofen', unit: 'viên', stock: 180, defaultUsage: 'Sáng 1, Tối 1 sau ăn no' },
  { id: 'med-11', code: 'MED-011', name: 'Meloxicam 7.5mg', activeIngredient: 'Meloxicam', unit: 'viên', stock: 140, defaultUsage: 'Uống 1 viên/ngày sau ăn tối' },
  { id: 'med-12', code: 'MED-012', name: 'Celecoxib 200mg', activeIngredient: 'Celecoxib', unit: 'viên', stock: 95, defaultUsage: 'Sáng 1 viên sau ăn' },

  // Kháng sinh
  { id: 'med-4', code: 'MED-004', name: 'Amoxicillin 500mg', activeIngredient: 'Penicillin', unit: 'viên', stock: 150, defaultUsage: 'Sáng 1, Chiều 1, Tối 1 sau ăn' },
  { id: 'med-13', code: 'MED-013', name: 'Augmentin 625mg', activeIngredient: 'Amoxicillin/Clavulanate', unit: 'viên', stock: 110, defaultUsage: 'Sáng 1, Tối 1 sau ăn' },
  { id: 'med-14', code: 'MED-014', name: 'Cefuroxim 500mg', activeIngredient: 'Cefuroxime', unit: 'viên', stock: 130, defaultUsage: 'Sáng 1, Tối 1 sau ăn' },
  { id: 'med-15', code: 'MED-015', name: 'Azithromycin 500mg', activeIngredient: 'Azithromycin', unit: 'viên', stock: 80, defaultUsage: 'Uống 1 viên/ngày trước ăn 1 giờ' },

  // Hô hấp - Dị ứng
  { id: 'med-3', code: 'MED-003', name: 'Acetylcysteine 200mg', activeIngredient: 'Acetylcysteine', unit: 'gói', stock: 200, defaultUsage: 'Sáng 1 gói, Tối 1 gói sau ăn' },
  { id: 'med-16', code: 'MED-016', name: 'Ambroxol 30mg', activeIngredient: 'Ambroxol', unit: 'viên', stock: 180, defaultUsage: 'Sáng 1, Chiều 1 sau ăn' },
  { id: 'med-9', code: 'MED-009', name: 'Cetirizine 10mg', activeIngredient: 'Cetirizine', unit: 'viên', stock: 260, defaultUsage: 'Tối 1 viên trước khi ngủ' },
  { id: 'med-17', code: 'MED-017', name: 'Loratadine 10mg', activeIngredient: 'Loratadine', unit: 'viên', stock: 240, defaultUsage: 'Sáng 1 viên sau ăn' },
  { id: 'med-18', code: 'MED-018', name: 'Fexofenadine 180mg', activeIngredient: 'Fexofenadine', unit: 'viên', stock: 160, defaultUsage: 'Uống 1 viên/ngày' },

  // Tim mạch - Huyết áp - Tiểu đường
  { id: 'med-2', code: 'MED-002', name: 'Amlodipine 5mg', activeIngredient: 'Amlodipine', unit: 'viên', stock: 300, defaultUsage: 'Sáng 1 viên sau ăn sáng' },
  { id: 'med-8', code: 'MED-008', name: 'Losartan 50mg', activeIngredient: 'Losartan', unit: 'viên', stock: 150, defaultUsage: 'Sáng 1 viên' },
  { id: 'med-6', code: 'MED-006', name: 'Aspirin 81mg', activeIngredient: 'Aspirin', unit: 'viên', stock: 120, defaultUsage: 'Uống 1 viên sau ăn tối' },
  { id: 'med-19', code: 'MED-019', name: 'Atorvastatin 20mg', activeIngredient: 'Atorvastatin', unit: 'viên', stock: 170, defaultUsage: 'Tối 1 viên sau ăn' },
  { id: 'med-20', code: 'MED-020', name: 'Metformin 850mg', activeIngredient: 'Metformin', unit: 'viên', stock: 220, defaultUsage: 'Sáng 1, Tối 1 trong bữa ăn' },

  // Tiêu hóa
  { id: 'med-10', code: 'MED-010', name: 'Omeprazole 20mg', activeIngredient: 'Omeprazole', unit: 'viên', stock: 8, defaultUsage: 'Sáng 1 viên trước ăn 30 phút' },
  { id: 'med-21', code: 'MED-021', name: 'Esomeprazole 40mg', activeIngredient: 'Esomeprazole', unit: 'viên', stock: 120, defaultUsage: 'Sáng 1 viên trước ăn 30 phút' },
  { id: 'med-22', code: 'MED-022', name: 'Domperidone 10mg', activeIngredient: 'Domperidone', unit: 'viên', stock: 190, defaultUsage: 'Sáng 1, Trưa 1, Tối 1 trước ăn 15 phút' },
  { id: 'med-23', code: 'MED-023', name: 'Smecta (Diosmectite 3g)', activeIngredient: 'Diosmectite', unit: 'gói', stock: 160, defaultUsage: 'Pha 1 gói/lần, ngày 3 lần' },
  { id: 'med-24', code: 'MED-024', name: 'Oresol (gói bù điện giải)', activeIngredient: 'Electrolytes', unit: 'gói', stock: 300, defaultUsage: 'Pha 1 gói với 200ml nước sôi để nguội, uống từng ngụm' },

  // Vitamin & hỗ trợ
  { id: 'med-25', code: 'MED-025', name: 'Vitamin C 500mg', activeIngredient: 'Ascorbic Acid', unit: 'viên', stock: 400, defaultUsage: 'Sáng 1 viên sau ăn' },
  { id: 'med-26', code: 'MED-026', name: 'Berberin 100mg', activeIngredient: 'Berberine', unit: 'viên', stock: 250, defaultUsage: 'Sáng 2, Tối 2 sau ăn' },
];
