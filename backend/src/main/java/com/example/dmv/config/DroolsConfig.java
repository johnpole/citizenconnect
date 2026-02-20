package com.example.dmv.config;

import org.kie.api.KieServices;
import org.kie.api.builder.KieBuilder;
import org.kie.api.builder.KieFileSystem;
import org.kie.api.builder.KieModule;
import org.kie.api.runtime.KieContainer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import java.io.IOException;
import java.util.Arrays;
import java.util.Comparator;

@Configuration
public class DroolsConfig {

    private static final String RULES_GLOB = "classpath:rules/*.drl";

    @Bean
    public KieContainer kieContainer() {
        try {
            KieServices kieServices = KieServices.Factory.get();
            KieFileSystem kieFileSystem = kieServices.newKieFileSystem();
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource[] resources = resolver.getResources(RULES_GLOB);
            Arrays.sort(resources, Comparator.comparing(resource -> {
                String name = resource.getFilename();
                return name == null ? "" : name;
            }));

            for (Resource resource : resources) {
                String fileName = resource.getFilename();
                if (fileName == null || !resource.exists()) {
                    continue;
                }
                String sourcePath = "src/main/resources/rules/" + fileName;
                kieFileSystem.write(sourcePath, kieServices.getResources().newInputStreamResource(resource.getInputStream()));
            }

            KieBuilder kieBuilder = kieServices.newKieBuilder(kieFileSystem);
            kieBuilder.buildAll();
            KieModule kieModule = kieBuilder.getKieModule();
            return kieServices.newKieContainer(kieModule.getReleaseId());
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to load Drools rule files", ex);
        }
    }
}
