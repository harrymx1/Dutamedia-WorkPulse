import { IsNotEmpty, Matches, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsNotEmpty({ message: 'Token atur ulang kata sandi wajib disertakan.' })
  token!: string;

  @IsNotEmpty({ message: 'Kata sandi baru wajib diisi.' })
  @MinLength(8, { message: 'Kata sandi baru minimal terdiri dari 8 karakter.' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Kata sandi baru wajib minimal 8 karakter dengan kombinasi huruf dan angka.',
  })
  password!: string;
}
