package vn.medicore.his;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class MediCoreApplication {
    public static void main(String[] args) {
        SpringApplication.run(MediCoreApplication.class, args);
    }
}
