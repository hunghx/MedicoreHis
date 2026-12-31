package vn.medicore.his.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import vn.medicore.his.entity.User;
import vn.medicore.his.repository.UserRepository;

import java.util.Map;

@Component
public class DataInitializer implements CommandLineRunner {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        // Ensure all demo accounts imported from SQL have valid BCrypt hashes
        Map<String, String> demoPasswords = Map.of(
            "admin", "Admin@123",
            "manager", "Manager@123",
            "bs_huy", "Doctor@123",
            "bs_maianh", "Doctor@123",
            "bs_trong", "Doctor@123",
            "bs_bao", "Doctor@123",
            "bs_yen", "Doctor@123",
            "receptionist", "Recep@123",
            "nurse", "Nurse@123",
            "pharmacist", "Pharma@123"
        );
        demoPasswords.forEach((username, rawPass) -> {
            User u = userRepository.findByUsername(username).orElse(null);
            if (u != null && u.getPasswordHash().contains("z8Z6z8Z6")) {
                u.setPasswordHash(passwordEncoder.encode(rawPass));
                userRepository.save(u);
            }
        });
    }
}
