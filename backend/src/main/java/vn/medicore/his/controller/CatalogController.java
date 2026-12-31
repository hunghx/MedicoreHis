package vn.medicore.his.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.medicore.his.entity.Medicine;
import vn.medicore.his.repository.MedicineRepository;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/catalog")
public class CatalogController {
    private static final List<Map<String, String>> ICD10_CATALOG = List.of(
        Map.of("code", "J00",   "name", "Viêm mũi họng cấp (cảm lạnh thông thường)"),
        Map.of("code", "J01.9", "name", "Viêm xoang cấp, không xác định"),
        Map.of("code", "J02.9", "name", "Viêm họng cấp, không xác định"),
        Map.of("code", "J03.9", "name", "Viêm amidan cấp, không xác định"),
        Map.of("code", "J06.9", "name", "Nhiễm khuẩn đường hô hấp trên cấp"),
        Map.of("code", "J20.9", "name", "Viêm phế quản cấp, không xác định"),
        Map.of("code", "J30.4", "name", "Viêm mũi dị ứng, không xác định"),
        Map.of("code", "J45.9", "name", "Hen phế quản, không xác định"),
        Map.of("code", "I10",   "name", "Tăng huyết áp vô căn (nguyên phát)"),
        Map.of("code", "I20.9", "name", "Cơn đau thắt ngực, không xác định"),
        Map.of("code", "I49.9", "name", "Rối loạn nhịp tim, không xác định"),
        Map.of("code", "E78.5", "name", "Tăng lipid máu, không xác định"),
        Map.of("code", "K21.9", "name", "Trào ngược dạ dày - thực quản"),
        Map.of("code", "K29.7", "name", "Viêm dạ dày, không xác định"),
        Map.of("code", "K30",   "name", "Khó tiêu chức năng"),
        Map.of("code", "A09",   "name", "Tiêu chảy và viêm dạ dày ruột nhiễm khuẩn"),
        Map.of("code", "K59.0", "name", "Táo bón"),
        Map.of("code", "E11",   "name", "Đái tháo đường typ 2"),
        Map.of("code", "E03.9", "name", "Suy giáp, không xác định"),
        Map.of("code", "M10.9", "name", "Bệnh gút (Gout), không xác định"),
        Map.of("code", "M54.2", "name", "Đau vùng cổ"),
        Map.of("code", "M54.5", "name", "Đau thắt lưng"),
        Map.of("code", "M17.9", "name", "Thoái hóa khớp gối"),
        Map.of("code", "M79.1", "name", "Đau cơ"),
        Map.of("code", "G43.9", "name", "Đau nửa đầu (Migraine)"),
        Map.of("code", "G47.0", "name", "Rối loạn giấc ngủ (mất ngủ)"),
        Map.of("code", "R51",   "name", "Đau đầu"),
        Map.of("code", "R42",   "name", "Chóng mặt và hoa mắt"),
        Map.of("code", "R05",   "name", "Ho"),
        Map.of("code", "R50.9", "name", "Sốt, không xác định"),
        Map.of("code", "H66.9", "name", "Viêm tai giữa, không xác định"),
        Map.of("code", "H10.9", "name", "Viêm kết mạc, không xác định"),
        Map.of("code", "L20.9", "name", "Viêm da cơ địa"),
        Map.of("code", "L50.9", "name", "Mề đay, không xác định"),
        Map.of("code", "N39.0", "name", "Nhiễm khuẩn đường tiết niệu"),
        Map.of("code", "Z00.0", "name", "Khám sức khỏe tổng quát")
    );

    private final MedicineRepository medicineRepository;

    public CatalogController(MedicineRepository medicineRepository) {
        this.medicineRepository = medicineRepository;
    }

    @GetMapping("/icd10")
    @PreAuthorize("hasAuthority('EMR_PHI_READ')")
    public List<Map<String, String>> listIcd10(@RequestParam(required = false) String q) {
        if (q == null || q.isBlank()) return ICD10_CATALOG;
        String lower = q.trim().toLowerCase();
        return ICD10_CATALOG.stream()
            .filter(i -> i.get("code").toLowerCase().contains(lower) || i.get("name").toLowerCase().contains(lower))
            .toList();
    }

    @GetMapping("/medicines")
    @PreAuthorize("hasAnyAuthority('PRESCRIPTION_WRITE', 'PRESCRIPTION_READ', 'EMR_PHI_READ')")
    public List<Medicine> listMedicines(@RequestParam(required = false) String q) {
        List<Medicine> all = medicineRepository.findByActiveTrueOrderByMedicineNameAsc();
        if (q == null || q.isBlank()) return all;
        String lower = q.trim().toLowerCase();
        return all.stream()
            .filter(m -> m.getMedicineName().toLowerCase().contains(lower)
                || m.getActiveIngredient().toLowerCase().contains(lower)
                || m.getMedicineCode().toLowerCase().contains(lower))
            .toList();
    }
}
