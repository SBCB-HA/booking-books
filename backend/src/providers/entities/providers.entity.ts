
import { Check, Entity, Column, CreateDateColumn, PrimaryColumn, UpdateDateColumn } from "typeorm";



@Entity('Providers')
@Check('provider_coordinates_check', `("latitude" IS NULL AND "longitude" IS NULL) OR ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)`)
export class Provider {
    @PrimaryColumn({ type: 'text' })
    id: string

    @Column({ type: 'text' })
    name: string

    @Column({ type: 'text', nullable: true })
    description: string | null;
    @Column({ type: 'text', unique: true })
    email: string

    @Column({ type: 'text', unique: true })
    phone: string

    @Column({ type: 'text' })
    address: string

    @Column({ type: 'double precision', nullable: true })
    latitude: number | null

    @Column({ type: 'double precision', nullable: true })
    longitude: number | null

    @Column({ type: 'boolean', default: true })
    isActive: boolean

    @CreateDateColumn({ type: 'timestamp', precision: 3 })
    createdAt: Date

    @UpdateDateColumn({ type: 'timestamp', precision: 3 })
    updatedAt: Date;
}
